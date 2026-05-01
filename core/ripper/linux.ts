import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { promisify } from 'node:util';
import { describeMissing } from './tools';

const execFileAsync = promisify(execFile);

export interface TocEntry {
  trackNumber: number;
  startFrame: number;
  lengthFrames: number;
}

export async function detectLinuxDrive(): Promise<string | null> {
  const candidates = ['/dev/sr0', '/dev/sr1', '/dev/cdrom', '/dev/dvd'];
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Reads CD TOC using available Linux tools.
 * On Linux, CD reading requires either:
 * - cd-discid (Debian/Ubuntu: apt install cd-discid)
 * - cdparanoia (Debian/Ubuntu: apt install cdparanoia)
 * - cdrdao (Debian/Ubuntu: apt install cdrdao)
 * 
 * These tools use ioctl system calls which require native code.
 * A future version could bundle a native Node addon for direct CD access.
 */
async function readWithCdDiscid(devicePath: string): Promise<TocEntry[]> {
  const { stdout } = await execFileAsync('cd-discid', [devicePath], { timeout: 8000 });
  // Format: <discid> <trackcount> <offset1> ... <offsetN> <totalseconds>
  const parts = stdout.trim().split(/\s+/);
  if (parts.length < 3) return [];
  const trackCount = parseInt(parts[1], 10);
  if (Number.isNaN(trackCount)) return [];
  const offsets = parts.slice(2, 2 + trackCount).map(Number);
  const totalSeconds = Number(parts[2 + trackCount]);
  const leadOut = totalSeconds * 75;
  return offsets.map((offset, i) => ({
    trackNumber: i + 1,
    startFrame: offset,
    lengthFrames: (offsets[i + 1] ?? leadOut) - offset
  }));
}

async function readWithCdrdao(devicePath: string): Promise<TocEntry[]> {
  const { stdout } = await execFileAsync('cdrdao', ['disk-info', '--device', devicePath], { timeout: 8000 });
  const tracks: TocEntry[] = [];
  let trackNum = 0;
  for (const line of stdout.split('\n')) {
    const match = /^\s*(\d+)\s+\d+\s+(\d+):(\d+):(\d+)/.exec(line);
    if (match) {
      trackNum++;
      const mm = parseInt(match[2], 10);
      const ss = parseInt(match[3], 10);
      const ff = parseInt(match[4], 10);
      tracks.push({
        trackNumber: trackNum,
        startFrame: mm * 60 * 75 + ss * 75 + ff,
        lengthFrames: 0
      });
    }
  }
  for (let i = 0; i < tracks.length - 1; i++) {
    tracks[i].lengthFrames = tracks[i + 1].startFrame - tracks[i].startFrame;
  }
  return tracks.filter((t) => t.lengthFrames > 0 || t.trackNumber === tracks.length);
}

async function readWithCdparanoia(): Promise<TocEntry[]> {
  const result = await execFileAsync('cdparanoia', ['-Q', '--', '-1'], { timeout: 8000 })
    .catch((e: { stderr?: string }) => ({ stderr: e.stderr ?? '', stdout: '' })) as { stderr: string };
  const tracks: TocEntry[] = [];
  for (const line of result.stderr.split('\n')) {
    const m = /^\s+(\d+)\.\s+\d+\s+\[\S+\]\s+(\d+)\s+/.exec(line);
    if (m) tracks.push({ trackNumber: parseInt(m[1], 10), startFrame: parseInt(m[2], 10), lengthFrames: 0 });
  }
  for (let i = 0; i < tracks.length - 1; i++) {
    tracks[i].lengthFrames = tracks[i + 1].startFrame - tracks[i].startFrame;
  }
  return tracks.filter((t) => t.lengthFrames > 0);
}

export async function readLinuxToc(devicePath: string): Promise<TocEntry[]> {
  // Try cd-discid first (lightweight, fast)
  try {
    return await readWithCdDiscid(devicePath);
  } catch { /* fall through */ }
  try {
    const t = await readWithCdrdao(devicePath);
    if (t.length) return t;
  } catch { /* fall through */ }
  try {
    const t = await readWithCdparanoia();
    if (t.length) return t;
  } catch { /* fall through */ }
  throw new Error(await describeMissing('toc'));
}
