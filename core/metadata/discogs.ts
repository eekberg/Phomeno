import axios from 'axios';
import type { Release } from '../session/schema';
import type { DiscInfo, MatchCandidate } from '../utils/contracts';
import { demoLibraryReleases, demoMatches } from '../utils/demoData';

const DISCOGS_API = 'https://api.discogs.com';
const USER_AGENT = 'Phomeno/0.1 (https://github.com/eekberg/phomeno)';

function resolveToken(token?: string): string | undefined {
  return token || process.env.DISCOGS_TOKEN || undefined;
}

function fallbackReleaseById(releaseId: number): Release | null {
  return demoLibraryReleases.find((release) => release.discogs_release_id === releaseId) ?? null;
}

export async function searchDiscogsMatches(disc: DiscInfo, token?: string): Promise<MatchCandidate[]> {
  const resolvedToken = resolveToken(token);
  if (!resolvedToken) {
    return demoMatches;
  }

  // Don't search if disc detection failed
  if (!disc.discId || disc.discId === 'no-disc' || disc.discId === 'unknown' || disc.tracks.length === 0) {
    return [];
  }

  try {
    const response = await axios.get(`${DISCOGS_API}/database/search`, {
      params: {
        q: disc.tracks[0]?.title ?? disc.discId,
        type: 'release',
        per_page: 5,
        token: resolvedToken
      },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000
    });

    const results = Array.isArray(response.data?.results) ? (response.data.results as Record<string, unknown>[]) : [];
    return results
      .map((result, index) => {
        const id = Number(result.id ?? 0);
        return {
          matchId: `discogs:${id}`,
          source: 'discogs' as const,
          score: Math.max(70, 95 - index * 6),
          discogsReleaseId: id,
          coverArtUrl: typeof result.thumb === 'string' && result.thumb ? String(result.thumb) : (typeof result.cover_image === 'string' ? String(result.cover_image) : undefined),
          title: String(result.title ?? 'Unknown Release'),
          artist: String(result.artist ?? String(result.title ?? 'Unknown Artist')).split(' - ')[0],
          year: typeof result.year === 'number' ? result.year : undefined,
          label: Array.isArray(result.label) ? String(result.label[0] ?? '') : undefined,
          country: typeof result.country === 'string' ? String(result.country) : undefined,
          format: Array.isArray(result.format) ? (result.format as unknown[]).map((v) => String(v)).join(', ') : undefined,
          genre: Array.isArray(result.genre) ? (result.genre as unknown[]).map((v) => String(v)) : undefined,
          styles: Array.isArray(result.style) ? (result.style as unknown[]).map((v) => String(v)) : undefined,
          tracks: disc.tracks.map((track) => ({
            trackNumber: track.number,
            title: track.title ?? `Track ${track.number}`,
            duration: track.durationSeconds
          }))
        };
      })
      .filter((match) => match.discogsReleaseId > 0);
  } catch {
    return [];
  }
}

export async function searchDiscogsText(query: string, token?: string): Promise<MatchCandidate[]> {
  const resolvedToken = resolveToken(token);
  if (!resolvedToken || !query.trim()) {
    return [];
  }

  try {
    const response = await axios.get(`${DISCOGS_API}/database/search`, {
      params: {
        q: query.trim(),
        type: 'release',
        per_page: 5,
        token: resolvedToken
      },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000
    });

    const results = Array.isArray(response.data?.results) ? (response.data.results as Record<string, unknown>[]) : [];
    return results
      .map((result, index) => {
        const id = Number(result.id ?? 0);
        return {
          matchId: `discogs:${id}`,
          source: 'discogs' as const,
          score: Math.max(70, 95 - index * 6),
          discogsReleaseId: id,
          coverArtUrl: typeof result.thumb === 'string' && result.thumb ? String(result.thumb) : (typeof result.cover_image === 'string' ? String(result.cover_image) : undefined),
          title: String(result.title ?? 'Unknown Release').split(' - ').slice(1).join(' - ') || String(result.title ?? 'Unknown Release'),
          artist: String(result.title ?? 'Unknown Artist').split(' - ')[0],
          year: typeof result.year === 'number' ? result.year : (result.year ? Number(result.year) : undefined),
          label: Array.isArray(result.label) ? String(result.label[0] ?? '') : undefined,
          country: typeof result.country === 'string' ? String(result.country) : undefined,
          format: Array.isArray(result.format) ? (result.format as unknown[]).map((v) => String(v)).join(', ') : undefined,
          genre: Array.isArray(result.genre) ? (result.genre as unknown[]).map((v) => String(v)) : undefined,
          styles: Array.isArray(result.style) ? (result.style as unknown[]).map((v) => String(v)) : undefined,
          tracks: []
        };
      })
      .filter((match) => match.discogsReleaseId > 0);
  } catch {
    return [];
  }
}

export async function fetchDiscogsReleaseMetadata(releaseId: number, token?: string): Promise<Release | null> {
  const resolvedToken = resolveToken(token);
  if (!resolvedToken) {
    return fallbackReleaseById(releaseId);
  }

  try {
    const response = await axios.get(`${DISCOGS_API}/releases/${releaseId}`, {
      params: { token: resolvedToken },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000
    });

    const data = response.data as Record<string, unknown>;
    const artists = Array.isArray(data.artists) ? (data.artists as Array<Record<string, unknown>>) : [];
    const labels = Array.isArray(data.labels) ? (data.labels as Array<Record<string, unknown>>) : [];
    const tracklist = Array.isArray(data.tracklist) ? (data.tracklist as Array<Record<string, unknown>>) : [];
    const title = String(data.title ?? 'Unknown Release');
    const artist = artists.map((e) => String(e.name ?? '')).filter(Boolean).join(', ') || 'Unknown Artist';

    return {
      discogs_release_id: releaseId,
      artist,
      album: title,
      year: typeof data.year === 'number' ? data.year : undefined,
      label: labels.length > 0 ? String(labels[0].name ?? '') : undefined,
      genre: Array.isArray(data.genres) ? (data.genres as unknown[]).map((v) => String(v)) : undefined,
      path: fallbackReleaseById(releaseId)?.path ?? '',
      tracks: tracklist
        .filter((e) => !e.type_ || e.type_ === 'track')
        .map((e, idx) => ({
          track_number: idx + 1,
          title: String(e.title ?? `Track ${idx + 1}`),
          duration: 0,
          file: ''
        })),
      catalog_number: labels.length > 0 && labels[0].catno ? String(labels[0].catno) : undefined,
      country: typeof data.country === 'string' ? String(data.country) : undefined,
      format: Array.isArray(data.formats)
        ? (data.formats as Array<Record<string, unknown>>)
            .map((f) => String(f.name ?? ''))
            .filter(Boolean)
            .join(', ')
        : undefined,
      styles: Array.isArray(data.styles) ? (data.styles as unknown[]).map((v) => String(v)) : undefined,
      notes: typeof data.notes === 'string' ? String(data.notes) : undefined
    };
  } catch {
    return fallbackReleaseById(releaseId);
  }
}
