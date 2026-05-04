import axios from 'axios';
import type { DiscInfo, MatchCandidate } from '../utils/contracts';

const MB_BASE = 'https://musicbrainz.org/ws/2';
const USER_AGENT = 'Phomeno/0.1 (https://github.com/eekberg/phomeno)';

interface MbRelease {
  id: string;
  title: string;
  date?: string;
  'artist-credit'?: Array<{ artist: { name: string } }>;
  'label-info'?: Array<{ label: { name: string } }>;
  genres?: Array<{ name: string }>;
  media?: Array<{ tracks: Array<{ position: number; title: string; length?: number }> }>;
}

function mbReleaseToCandidate(release: MbRelease, disc: DiscInfo, score: number): MatchCandidate {
  const artist = release['artist-credit']?.map((c) => c.artist.name).join(', ') ?? 'Unknown Artist';
  const year = release.date ? parseInt(release.date.slice(0, 4), 10) : undefined;
  const label = release['label-info']?.[0]?.label?.name;
  const genre = release.genres?.map((g) => g.name);
  const rawTracks = release.media?.[0]?.tracks ?? [];

  const tracks =
    rawTracks.length > 0
      ? rawTracks.map((t) => ({
          trackNumber: t.position,
          title: t.title,
          duration: typeof t.length === 'number' ? t.length / 1000 : (disc.tracks[t.position - 1]?.durationSeconds ?? 0)
        }))
      : disc.tracks.map((t) => ({
          trackNumber: t.number,
          title: t.title ?? `Track ${t.number}`,
          duration: t.durationSeconds
        }));

  return {
    matchId: `mb:${release.id}`,
    source: 'musicbrainz',
    score,
    discogsReleaseId: 0, // MB-only result; no Discogs ID
    musicBrainzReleaseId: release.id,
    coverArtUrl: `https://coverartarchive.org/release/${release.id}/front-250`,
    title: release.title,
    artist,
    year,
    label,
    genre,
    tracks
  };
}

export async function lookupMusicBrainzCandidates(disc: DiscInfo): Promise<MatchCandidate[]> {
  if (!disc.discId || disc.discId.startsWith('demo-') || disc.discId === 'unknown' || disc.discId === 'no-disc') {
    return [];
  }

  // Step 1: Try exact disc ID match
  try {
    const response = await axios.get(`${MB_BASE}/discid/${disc.discId}`, {
      params: { inc: 'artist-credits+recordings+genres+labels', fmt: 'json' },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000
    });

    const releases: MbRelease[] = (response.data as { releases?: MbRelease[] }).releases ?? [];
    if (releases.length > 0) {
      return releases
        .slice(0, 5)
        .map((r, i) => mbReleaseToCandidate(r, disc, Math.max(85, 98 - i * 3)));
    }
  } catch {
    // Exact match failed, no fallback
  }

  // If exact disc ID match fails, give up - fuzzy matching is impractical
  return [];
}

async function fuzzySearchMusicBrainz(disc: DiscInfo): Promise<MatchCandidate[]> {
  try {
    const trackCount = disc.trackCount;
    console.log(`[MusicBrainz] Starting fuzzy search for ${trackCount} tracks`);
    
    // Search by track count - get top results
    const response = await axios.get(`${MB_BASE}/release`, {
      params: {
        query: `tracks:${trackCount} AND status:official`,
        fmt: 'json',
        limit: 100
      },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 10000
    });

    const searchResults = (response.data as { releases?: Array<MbRelease & { media?: Array<{ 'track-count'?: number }> }> }).releases ?? [];
    console.log(`[MusicBrainz] Found ${searchResults.length} search results`);
    
    // Filter to only those with matching track count in first medium
    const exactTrackMatches = searchResults.filter(r => {
      const firstMediumTrackCount = r.media?.[0]?.['track-count'];
      return firstMediumTrackCount === trackCount;
    }).slice(0, 15);
    console.log(`[MusicBrainz] ${exactTrackMatches.length} releases with exact track count match`);

    // Fetch details in parallel batches to speed things up
    const candidates: MatchCandidate[] = [];
    const batchSize = 3;
    
    for (let i = 0; i < Math.min(exactTrackMatches.length, 9); i += batchSize) {
      const batch = exactTrackMatches.slice(i, i + batchSize);
      
      const batchResults = await Promise.allSettled(
        batch.map(async (result) => {
          // Small delay between batches only
          if (i > 0) await new Promise(resolve => setTimeout(resolve, 1200));
          
          const detailResponse = await axios.get(`${MB_BASE}/release/${result.id}`, {
            params: { inc: 'artist-credits+recordings+labels+genres', fmt: 'json' },
            headers: { 'User-Agent': USER_AGENT },
            timeout: 8000
          });

          const release: MbRelease = detailResponse.data as MbRelease;
          const tracks = release.media?.[0]?.tracks ?? [];
          
          if (tracks.length !== trackCount) return null;

          // Calculate duration similarity score
          let totalDiff = 0;
          let tracksWithDuration = 0;
          
          for (let j = 0; j < Math.min(tracks.length, disc.tracks.length); j++) {
            const mbDuration = (tracks[j].length ?? 0) / 1000;
            if (mbDuration === 0) continue;
            
            const discDuration = disc.tracks[j].durationSeconds;
            totalDiff += Math.abs(mbDuration - discDuration);
            tracksWithDuration++;
          }

          if (tracksWithDuration === 0) return null;
          
          // Average difference per track
          const avgDiff = totalDiff / tracksWithDuration;
          
          // Score: start at 80, lose 10 points per second of average difference
          let score = Math.max(50, 80 - Math.floor(avgDiff * 10));
          
          // Only include if avg diff < 5 seconds per track
          if (avgDiff <= 5) {
            return mbReleaseToCandidate(release, disc, score);
          }
          
          return null;
        })
      );

      // Collect successful results
      for (const result of batchResults) {
        if (result.status === 'fulfilled' && result.value) {
          candidates.push(result.value);
        }
      }

      if (candidates.length >= 5) break;
    }

    console.log(`[MusicBrainz] Fuzzy search returning ${candidates.length} candidates`);
    return candidates
      .filter(c => c !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  } catch (err) {
    console.error('[MusicBrainz] Fuzzy search error:', err);
    return [];
  }
}
