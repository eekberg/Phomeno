import axios from 'axios';
import fs from 'fs-extra';
import path from 'node:path';
import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import NodeID3 from 'node-id3';
import type { MatchCandidate } from '../utils/contracts';

const USER_AGENT = 'DubRipper/0.1 (+https://github.com/local/dubripper)';

interface CoverArtFetch {
  bytes: Buffer;
  mimeType: string;
  sourceUrl: string;
}

/**
 * Build the list of URLs to try for high-resolution cover art, in priority order.
 *
 * Priorities:
 *   1. MusicBrainz Cover Art Archive at full size (when we have an MBID — best quality)
 *   2. Discogs / other source URL already attached to the candidate
 *   3. MusicBrainz CAA at smaller sizes as a last resort
 */
function buildCoverArtCandidates(candidate: MatchCandidate): string[] {
  const urls: string[] = [];

  if (candidate.musicBrainzReleaseId) {
    urls.push(`https://coverartarchive.org/release/${candidate.musicBrainzReleaseId}/front-1200`);
    urls.push(`https://coverartarchive.org/release/${candidate.musicBrainzReleaseId}/front-500`);
    urls.push(`https://coverartarchive.org/release/${candidate.musicBrainzReleaseId}/front`);
  }

  if (candidate.coverArtUrl) {
    // Attempt to upgrade common thumbnail patterns to full resolution.
    let upgraded = candidate.coverArtUrl;
    upgraded = upgraded.replace('/front-250', '/front-500');
    urls.push(upgraded);
    if (upgraded !== candidate.coverArtUrl) urls.push(candidate.coverArtUrl);
  }

  // De-duplicate while preserving order
  return [...new Set(urls)];
}

/**
 * Try every candidate URL until one returns image bytes.
 * Returns null if none of them work (offline, 404, etc.).
 */
export async function fetchCoverArt(candidate: MatchCandidate): Promise<CoverArtFetch | null> {
  const urls = buildCoverArtCandidates(candidate);

  // Fallback: if we don't have any direct URLs (e.g. FreeDB-only match),
  // ask MusicBrainz for a release matching artist+album and use that MBID
  // against the Cover Art Archive.
  if (urls.length === 0 && candidate.artist && candidate.title) {
    const mbid = await lookupMusicBrainzReleaseId(candidate.artist, candidate.title);
    if (mbid) {
      urls.push(
        `https://coverartarchive.org/release/${mbid}/front-1200`,
        `https://coverartarchive.org/release/${mbid}/front-500`,
        `https://coverartarchive.org/release/${mbid}/front`
      );
    }
  }

  if (urls.length === 0) return null;

  for (const url of urls) {
    try {
      const response = await axios.get<ArrayBuffer>(url, {
        responseType: 'arraybuffer',
        headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
        timeout: 12000,
        maxRedirects: 5,
        validateStatus: (s) => s >= 200 && s < 300
      });
      const ct = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      const mimeType = ct.startsWith('image/') ? ct : 'image/jpeg';
      const bytes = Buffer.from(response.data);
      if (bytes.length > 0) {
        return { bytes, mimeType, sourceUrl: url };
      }
    } catch {
      // try next URL
    }
  }
  return null;
}

/**
 * Best-effort MusicBrainz text search to recover an MBID from artist + album.
 * Used as a last-ditch fallback for FreeDB-only matches that carry no art URL.
 */
async function lookupMusicBrainzReleaseId(artist: string, album: string): Promise<string | null> {
  try {
    const query = `release:"${album.replace(/"/g, '')}" AND artist:"${artist.replace(/"/g, '')}"`;
    const response = await axios.get('https://musicbrainz.org/ws/2/release/', {
      params: { query, fmt: 'json', limit: 1 },
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      timeout: 8000
    });
    const releases = response.data?.releases;
    if (Array.isArray(releases) && releases.length > 0 && typeof releases[0]?.id === 'string') {
      return releases[0].id as string;
    }
  } catch { /* ignore */ }
  return null;
}

/** Pick a sensible file extension from a MIME type. */
export function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/png': return 'png';
    case 'image/webp': return 'webp';
    case 'image/gif': return 'gif';
    case 'image/jpeg':
    case 'image/jpg':
    default: return 'jpg';
  }
}

/**
 * Embed cover art into an MP3 file using ID3v2 APIC.
 */
export function embedCoverInMp3(filePath: string, art: CoverArtFetch): void {
  // NodeID3.update merges with existing tags rather than overwriting.
  NodeID3.update(
    {
      image: {
        mime: art.mimeType,
        type: { id: 3, name: 'front cover' },
        description: 'Cover',
        imageBuffer: art.bytes
      }
    },
    filePath
  );
}

/**
 * Embed cover art into a FLAC file by remuxing through ffmpeg.
 * Atomic-ish: writes to a sibling .tmp file then renames.
 */
export async function embedCoverInFlac(filePath: string, coverFilePath: string): Promise<void> {
  if (!ffmpegPath) throw new Error('ffmpeg binary not found');
  const tmpPath = `${filePath}.cover.tmp.flac`;

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(
      ffmpegPath as string,
      [
        '-y',
        '-i', filePath,
        '-i', coverFilePath,
        '-map', '0:a',
        '-map', '1',
        '-c', 'copy',
        '-metadata:s:v', 'title=Album cover',
        '-metadata:s:v', 'comment=Cover (front)',
        '-disposition:v', 'attached_pic',
        tmpPath
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );
    let stderr = '';
    proc.stderr?.on('data', (c: Buffer) => { stderr += c.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code} embedding cover into ${path.basename(filePath)}:\n${stderr.slice(-300)}`));
    });
  });

  await fs.move(tmpPath, filePath, { overwrite: true });
}

/**
 * Save the cover art bytes to <releaseFolder>/cover.<ext> using the right extension
 * for the source MIME type. Returns the full saved path.
 */
export async function saveCoverArt(releaseFolder: string, art: CoverArtFetch): Promise<string> {
  const ext = extensionForMime(art.mimeType);
  const target = path.join(releaseFolder, `cover.${ext}`);
  await fs.writeFile(target, art.bytes);
  return target;
}
