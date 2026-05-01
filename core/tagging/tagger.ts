import fs from 'fs-extra';
import path from 'node:path';
import NodeID3 from 'node-id3';
import type { MatchCandidate, RipOptions } from '../utils/contracts';
import type { Release, Track } from '../session/schema';
import { fetchCoverArt, saveCoverArt, embedCoverInMp3, embedCoverInFlac } from './coverArt';

function sanitizeSegment(value: string): string {
  return value
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds the final release folder, moves ripped files from tempDir (if provided),
 * writes ID3 tags for MP3 files, and returns the structured Release record.
 *
 * When tempDir is omitted (demo mode) placeholder text files are written instead.
 */
export async function createTaggedRelease(
  candidate: MatchCandidate,
  options: RipOptions,
  tempDir?: string
): Promise<Release> {
  const releaseFolder = path.join(
    options.libraryRoot,
    sanitizeSegment(candidate.artist),
    sanitizeSegment(`${candidate.year ?? '0000'} - ${candidate.title}`)
  );

  await fs.ensureDir(releaseFolder);

  // Fetch cover art once for the whole release. Best-effort: a failure here must
  // not block the rip — most discs will still be fine without embedded art.
  let coverArtPath: string | undefined;
  let coverArt: Awaited<ReturnType<typeof fetchCoverArt>> = null;
  if (tempDir) {
    try {
      coverArt = await fetchCoverArt(candidate);
      if (coverArt) {
        coverArtPath = await saveCoverArt(releaseFolder, coverArt);
      }
    } catch {
      coverArt = null;
    }
  }

  const tracks: Track[] = [];
  const ext = options.format === 'flac' ? 'flac' : 'mp3';

  for (const track of candidate.tracks) {
    const filename = `${String(track.trackNumber).padStart(2, '0')} - ${sanitizeSegment(track.title)}.${ext}`;
    const filePath = path.join(releaseFolder, filename);

    if (tempDir) {
      const tempFile = path.join(tempDir, `${String(track.trackNumber).padStart(2, '0')}.${ext}`);
      if (await fs.pathExists(tempFile)) {
        await fs.move(tempFile, filePath, { overwrite: true });

        if (options.format === 'mp3') {
          NodeID3.write(
            {
              artist: candidate.artist,
              album: candidate.title,
              title: track.title,
              trackNumber: String(track.trackNumber),
              year: String(candidate.year ?? ''),
              genre: candidate.genre?.[0] ?? '',
              publisher: candidate.label ?? ''
            },
            filePath
          );
          if (coverArt) {
            try { embedCoverInMp3(filePath, coverArt); } catch { /* non-fatal */ }
          }
        } else if (options.format === 'flac' && coverArtPath) {
          try { await embedCoverInFlac(filePath, coverArtPath); } catch { /* non-fatal */ }
        }
        // FLAC tag text metadata is passed directly to ffmpeg during encoding via -metadata flags;
        // nothing extra is needed here for the FLAC case.
      } else {
        // Track rip file missing — write a placeholder so the session record is complete
        await fs.outputFile(filePath, `[DubRipper] rip output not found for track ${track.trackNumber}`, 'utf8');
      }
    } else {
      // Demo / no-disc mode — write a placeholder
      await fs.outputFile(
        filePath,
        [
          'DubRipper placeholder audio asset',
          `Artist: ${candidate.artist}`,
          `Album: ${candidate.title}`,
          `Track: ${track.trackNumber}`,
          `Discogs Release ID: ${candidate.discogsReleaseId}`
        ].join('\n'),
        'utf8'
      );
    }

    tracks.push({
      track_number: track.trackNumber,
      title: track.title,
      duration: track.duration,
      file: filename
    });
  }

  return {
    // Only persist a Discogs ID when one actually exists. FreeDB / MusicBrainz
    // matches will leave this undefined.
    discogs_release_id: candidate.discogsReleaseId && candidate.discogsReleaseId > 0
      ? candidate.discogsReleaseId
      : undefined,
    artist: candidate.artist,
    album: candidate.title,
    year: candidate.year,
    label: candidate.label,
    genre: candidate.genre,
    path: releaseFolder,
    tracks,
    // Advanced metadata captured opportunistically from the source candidate.
    musicbrainz_release_id: candidate.musicBrainzReleaseId,
    catalog_number: candidate.catalogNumber,
    country: candidate.country,
    format: candidate.format,
    styles: candidate.styles,
    notes: candidate.notes
  };
}
