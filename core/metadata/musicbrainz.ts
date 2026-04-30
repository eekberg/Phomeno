import axios from 'axios';
import type { DiscInfo, MatchCandidate } from '../utils/contracts';

const MB_BASE = 'https://musicbrainz.org/ws/2';
const USER_AGENT = 'DubRipper/0.1 (https://github.com/dubripper)';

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
    score,
    discogsReleaseId: 0, // MB-only result; no Discogs ID
    title: release.title,
    artist,
    year,
    label,
    genre,
    tracks
  };
}

export async function lookupMusicBrainzCandidates(disc: DiscInfo): Promise<MatchCandidate[]> {
  if (!disc.discId || disc.discId.startsWith('demo-') || disc.discId === 'unknown') {
    return [];
  }

  try {
    const response = await axios.get(`${MB_BASE}/discid/${disc.discId}`, {
      params: { inc: 'artist-credits+recordings+genres+labels', fmt: 'json' },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000
    });

    const releases: MbRelease[] = (response.data as { releases?: MbRelease[] }).releases ?? [];
    return releases
      .slice(0, 5)
      .map((r, i) => mbReleaseToCandidate(r, disc, Math.max(80, 95 - i * 4)));
  } catch {
    return [];
  }
}
