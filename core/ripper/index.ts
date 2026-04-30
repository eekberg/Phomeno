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
  const first = tracks[0].trackNumber;
  const last = tracks[tracks.length - 1].trackNumber;
  const leadOut = tracks[tracks.length - 1].startFrame + tracks[tracks.length - 1].lengthFrames;
  const hash = createHash('sha1');
  hash.update(first.toString(16).toUpperCase().padStart(2, '0'));
  hash.update(last.toString(16).toUpperCase().padStart(2, '0'));
  hash.update(leadOut.toString(16).toUpperCase().padStart(8, '0'));
  for (let i = 0; i < 99; i++) {
    hash.update((tracks[i]?.startFrame ?? 0).toString(16).toUpperCase().padStart(8, '0'));
  }
  return hash.digest('base64').replace(/\+/g, '.').replace(/\//g, '_').replace(/=/g, '-');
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

    const codecArgs =
      format === 'mp3'
        ? ['-c:a', 'libmp3lame', '-q:a', '0']
        : ['-c:a', 'flac', '-compression_level', '8'];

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

    if (platform === 'win32') {
      devicePath = await detectWindowsDrive();
      if (devicePath) toc = await readWindowsToc(devicePath);
    } else if (platform === 'darwin') {
      devicePath = await detectMacDrive();
      if (devicePath) toc = await readMacToc(devicePath);
    } else {
      devicePath = await detectLinuxDrive();
      if (devicePath) toc = await readLinuxToc(devicePath);
    }

    if (!devicePath || toc.length === 0) {
      return {
        ...demoDisc,
        status: 'no-disc',
        driveName: devicePath ?? 'No optical drive found'
      };
    }

    this.devicePath = devicePath;
    this.toc = toc;

    return {
      discId: computeDiscId(toc),
      driveName: devicePath,
      trackCount: toc.length,
      status: 'ready',
      tracks: toc.map((t) => ({
        number: t.trackNumber,
        durationSeconds: Math.round(t.lengthFrames / 75)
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
