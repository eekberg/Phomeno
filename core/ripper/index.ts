import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import ffmpegPath from 'ffmpeg-static';
import type { DiscInfo, RipOptions, RipProgressEvent } from '../utils/contracts';
import { demoDisc } from '../utils/demoData';
import { detectWindowsDrive, readWindowsToc } from './windows';
import { detectMacDrive, readMacToc } from './mac';
import { detectLinuxDrive, readLinuxToc } from './linux';
import type { TocEntry } from './windows';
import { pickTool, describeMissing, type DetectedTool } from './tools';

export interface RipResult {
  outputPath: string;
}

export interface Ripper {
  detectDisc(): Promise<DiscInfo>;
  rip(
    outputDir: string,
    options: RipOptions,
    onProgress: (event: RipProgressEvent) => void
  ): Promise<RipResult>;
}

function computeDiscId(tracks: TocEntry[]): string {
  if (tracks.length === 0) return 'unknown';
  
  // MusicBrainz disc ID calculation (SHA-1 based)
  // See: https://musicbrainz.org/doc/Disc_ID_Calculation
  const first = 1;
  const last = tracks.length;
  const leadOutFrame = tracks[tracks.length - 1].startFrame + tracks[tracks.length - 1].lengthFrames;
  
  // MusicBrainz uses sectors (frames + 150 pregap)
  const leadOutSector = leadOutFrame + 150;
  
  // Build the string to hash
  let discIdString = `${first.toString(16).toUpperCase().padStart(2, '0')} `;
  discIdString += `${last.toString(16).toUpperCase().padStart(2, '0')} `;
  discIdString += `${leadOutSector.toString(16).toUpperCase().padStart(8, '0')}`;
  
  // Add all 99 track offsets (pad with 0 if less than 99 tracks)
  for (let i = 0; i < 99; i++) {
    if (i < tracks.length) {
      const sector = tracks[i].startFrame + 150;
      discIdString += ` ${sector.toString(16).toUpperCase().padStart(8, '0')}`;
    } else {
      discIdString += ' 00000000';
    }
  }
  
  // SHA-1 hash and base64 encode
  const hash = createHash('sha1');
  hash.update(discIdString, 'ascii');
  return hash.digest('base64')
    .replace(/\+/g, '.')
    .replace(/\//g, '_')
    .replace(/=/g, '-');
}

function computeFreeDBDiscId(tracks: TocEntry[]): string {
  if (tracks.length === 0) return '00000000';
  
  // FreeDB/CDDB disc ID calculation
  // See: http://ftp.freedb.org/pub/freedb/latest/CDDBPROTO
  
  // Sum of decimal digits of track offsets in seconds
  // startFrame already includes the 150-frame pregap from cd-discid
  let n = 0;
  for (const track of tracks) {
    const offsetSeconds = Math.floor(track.startFrame / 75);
    let temp = offsetSeconds;
    while (temp > 0) {
      n += temp % 10;
      temp = Math.floor(temp / 10);
    }
  }
  
  // Total disc length per CDDB spec: (leadout_seconds - first_track_seconds)
  const lastTrack = tracks[tracks.length - 1];
  const lastTrackOffset = Math.floor(lastTrack.startFrame / 75);
  const lastTrackDuration = Math.round(lastTrack.lengthFrames / 75);
  const leadOutSeconds = lastTrackOffset + lastTrackDuration;
  const firstTrackSeconds = Math.floor(tracks[0].startFrame / 75);
  const totalSeconds = leadOutSeconds - firstTrackSeconds;
  
  // FreeDB ID = ((n % 0xff) << 24 | t << 8 | tracks.length)
  const discId = (((n % 0xff) << 24) | (totalSeconds << 8) | tracks.length) >>> 0;
  
  return discId.toString(16).padStart(8, '0');
}

/**
 * Build the appropriate CLI args for the chosen ripper to emit raw 16-bit signed
 * little-endian PCM (44.1 kHz, stereo) on stdout for a given 1-based track number.
 */
function buildRipperArgs(tool: DetectedTool, devicePath: string, trackNumber: number): string[] {
  switch (tool.command) {
    case 'cdparanoia':
      // -q quiet, -d device, -r raw 16-bit little-endian, track #, '-' stdout
      // (cdparanoia is conservative by default; --never-skip would mask read errors,
      // so we leave it off and surface them.)
      return ['-q', '-d', devicePath, '-r', String(trackNumber), '-'];
    case 'cdda2wav':
    case 'icedax':
      // dev=, track #, raw signed 16-bit, no header, write to stdout
      return [
        `dev=${devicePath}`,
        `-t`, String(trackNumber),
        '-no-infofile',
        '-output-format', 'raw',
        '-bits-per-sample', '16',
        '-channels', '2',
        '-rate', '44100',
        '-quiet',
        '-'
      ];
    default:
      throw new Error(`Unknown ripper tool: ${tool.command}`);
  }
}

/**
 * Friendlier explanation for common ripper exit failures.
 */
function explainRipperFailure(tool: DetectedTool, code: number | null, stderr: string, trackNumber: number): string {
  const tail = stderr.slice(-600).trim();
  const hints: string[] = [];
  if (/scsi_read|sense key|Input\/output error|read error|Unable to read/i.test(stderr)) {
    hints.push(
      'The drive could not read part of the disc. This usually means:',
      '  • the disc is dirty or scratched (try cleaning it with a soft cloth, centre-outward)',
      '  • the drive is struggling with this particular disc — try another drive if available',
      '  • the disc has copy protection that prevents standard ripping'
    );
  }
  if (/No medium found|not ready|NOT READY/i.test(stderr)) {
    hints.push('The drive reports no disc is present — it may have ejected or stopped responding.');
  }
  return [
    `${tool.displayName} exited ${code} while ripping track ${trackNumber}.`,
    hints.length ? hints.join('\n') : null,
    tail ? `\nLast output:\n${tail}` : null
  ].filter(Boolean).join('\n');
}

async function runPipedRip(
  devicePath: string,
  trackIndex: number,
  outputFile: string,
  codecArgs: string[]
): Promise<void> {
  if (!ffmpegPath) throw new Error('ffmpeg binary not found for this platform');

  const tool = await pickTool('rip');
  if (!tool) {
    throw new Error(await describeMissing('rip'));
  }

  const trackNumber = trackIndex + 1;
  const ripArgs = buildRipperArgs(tool, devicePath, trackNumber);

  const ffmpegArgs = [
    '-y',
    '-f', 's16le',           // raw PCM signed 16-bit little-endian
    '-ar', '44100',          // 44.1 kHz sample rate
    '-ac', '2',              // stereo
    '-i', 'pipe:0',          // read from stdin
    ...codecArgs,
    outputFile
  ];

  return new Promise<void>((resolve, reject) => {
    const ripper = spawn(tool.command, ripArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    const ffmpeg = spawn(ffmpegPath as string, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });

    let ripperStderr = '';
    let ffmpegStderr = '';
    ripper.stderr?.on('data', (c: Buffer) => { ripperStderr += c.toString(); });
    ffmpeg.stderr?.on('data', (c: Buffer) => { ffmpegStderr += c.toString(); });

    ripper.stdout?.pipe(ffmpeg.stdin!);

    ripper.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error(`${tool.displayName} disappeared from PATH after detection.`));
      } else {
        reject(err);
      }
    });
    ffmpeg.on('error', reject);

    let ripperDone = false;
    let ffmpegDone = false;
    let ripperCode: number | null = 0;
    let ffmpegCode: number | null = 0;

    const tryFinish = () => {
      if (!ripperDone || !ffmpegDone) return;
      if (ripperCode !== 0) {
        reject(new Error(explainRipperFailure(tool, ripperCode, ripperStderr, trackNumber)));
      } else if (ffmpegCode !== 0) {
        reject(new Error(`ffmpeg exited ${ffmpegCode} encoding track ${trackNumber}:\n${ffmpegStderr.slice(-400)}`));
      } else {
        resolve();
      }
    };

    ripper.on('close', (code) => {
      ripperCode = code;
      ripperDone = true;
      try { ffmpeg.stdin?.end(); } catch { /* ignore */ }
      tryFinish();
    });
    ffmpeg.on('close', (code) => {
      ffmpegCode = code;
      ffmpegDone = true;
      tryFinish();
    });
  });
}

function ripTrackWithFfmpeg(
  devicePath: string,
  trackIndex: number,
  outputFile: string,
  format: 'mp3' | 'flac'
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) {
      reject(new Error('ffmpeg binary not found for this platform'));
      return;
    }

    const platform = os.platform();
    const codecArgs =
      format === 'mp3'
        ? ['-c:a', 'libmp3lame', '-q:a', '0']
        : ['-c:a', 'flac', '-compression_level', '8'];

    // Audio CDs cannot be read directly by the bundled ffmpeg (no libcdio support).
    // On Linux/macOS, use whichever ripper is installed (cdparanoia / cdda2wav / icedax)
    // to extract raw audio and pipe it into ffmpeg for encoding.
    if (platform === 'linux' || platform === 'darwin') {
      void runPipedRip(devicePath, trackIndex, outputFile, codecArgs).then(resolve, reject);
      return;
    }

    // Windows: bundled ffmpeg should be able to read CD audio
    const args = [
      '-y',
      '-f', 'cdda',
      '-i', devicePath,
      '-map', `0:a:${trackIndex}`,
      ...codecArgs,
      outputFile
    ];

    const proc = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited ${code} ripping track ${trackIndex + 1}:\n${stderr.slice(-300)}`));
      }
    });
    proc.on('error', reject);
  });
}

class PlatformRipper implements Ripper {
  private devicePath: string | null = null;
  private toc: TocEntry[] = [];

  async detectDisc(): Promise<DiscInfo> {
    const platform = os.platform();
    let devicePath: string | null = null;
    let toc: TocEntry[] = [];
    let error: string | undefined;

    if (platform === 'win32') {
      devicePath = await detectWindowsDrive();
      if (devicePath) {
        try {
          toc = await readWindowsToc(devicePath);
        } catch (err) {
          error = err instanceof Error ? err.message : 'Failed to read CD';
        }
      }
    } else if (platform === 'darwin') {
      devicePath = await detectMacDrive();
      if (devicePath) {
        try {
          toc = await readMacToc(devicePath);
        } catch (err) {
          error = err instanceof Error ? err.message : 'Failed to read CD';
        }
      }
    } else {
      devicePath = await detectLinuxDrive();
      if (devicePath) {
        try {
          toc = await readLinuxToc(devicePath);
        } catch (err) {
          error = err instanceof Error ? err.message : 'Failed to read CD';
        }
      }
    }

    if (!devicePath) {
      return {
        discId: 'no-disc',
        driveName: 'No optical drive found',
        trackCount: 0,
        status: 'no-disc',
        tracks: []
      };
    }

    if (toc.length === 0) {
      return {
        discId: 'no-disc',
        driveName: error || `${devicePath} - No tracks detected`,
        trackCount: 0,
        status: 'no-disc',
        tracks: []
      };
    }

    this.devicePath = devicePath;
    this.toc = toc;

    const mbDiscId = computeDiscId(toc);
    const freedbDiscId = computeFreeDBDiscId(toc);

    return {
      discId: mbDiscId,
      freedbDiscId,
      driveName: devicePath,
      trackCount: toc.length,
      status: 'ready',
      tracks: toc.map((t) => ({
        number: t.trackNumber,
        durationSeconds: Math.round(t.lengthFrames / 75),
        frameOffset: t.startFrame
      }))
    };
  }

  async rip(
    outputDir: string,
    options: RipOptions,
    onProgress: (event: RipProgressEvent) => void
  ): Promise<RipResult> {
    const device = this.devicePath;
    const toc = this.toc;

    if (!device || toc.length === 0) {
      throw new Error('No disc detected. Run disc detection before ripping.');
    }

    await mkdir(outputDir, { recursive: true });

    const ext = options.format === 'flac' ? 'flac' : 'mp3';

    for (let i = 0; i < toc.length; i++) {
      const track = toc[i];
      onProgress({
        phase: 'ripping',
        message: `Ripping track ${track.trackNumber} of ${toc.length}`,
        progress: Math.round((i / toc.length) * 88) + 2
      });

      const outputFile = path.join(outputDir, `${String(track.trackNumber).padStart(2, '0')}.${ext}`);
      await ripTrackWithFfmpeg(device, i, outputFile, options.format);
    }

    return { outputPath: outputDir };
  }
}

export function createRipper(): Ripper {
  return new PlatformRipper();
}
