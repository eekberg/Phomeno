import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { promisify } from 'node:util';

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

export async function readLinuxToc(devicePath: string): Promise<TocEntry[]> {
  // Try cd-discid first (common on Debian/Ubuntu/Arch)
  try {
    const { stdout } = await execFileAsync('cd-discid', [devicePath], { timeout: 8000 });
    // Format: <discid> <trackcount> <offset1> ... <leadout>
    const parts = stdout.trim().split(/\s+/);
    if (parts.length < 3) return [];
    const trackCount = parseInt(parts[1], 10);
    if (Number.isNaN(trackCount)) return [];
    const offsets = parts.slice(2, 2 + trackCount).map(Number);
    const leadOut = Number(parts[2 + trackCount]);
    return offsets.map((offset, i) => ({
      trackNumber: i + 1,
      startFrame: offset,
      lengthFrames: (offsets[i + 1] ?? leadOut) - offset
    }));
  } catch { /* fall through */ }

  // Fallback: cdparanoia -Q outputs TOC to stderr
  try {
    // cdparanoia -Q writes to stderr, so we capture it
    const { stderr } = await execFileAsync('cdparanoia', ['-Q', '--', '-1'], {
      timeout: 8000
    }).catch((e: { stderr?: string }) => ({ stderr: e.stderr ?? '' })) as { stderr: string };
    const tracks: TocEntry[] = [];
    for (const line of stderr.split('\n')) {
      // Line format: "  1.  241 [03:12.01]  150 [00:02.00]"
      const m = /^\s+(\d+)\.\s+\d+\s+\[\S+\]\s+(\d+)\s+/.exec(line);
      if (m) tracks.push({ trackNumber: parseInt(m[1], 10), startFrame: parseInt(m[2], 10), lengthFrames: 0 });
    }
    for (let i = 0; i < tracks.length - 1; i++) {
      tracks[i].lengthFrames = tracks[i + 1].startFrame - tracks[i].startFrame;
    }
    return tracks.filter((t) => t.lengthFrames > 0);
  } catch {
    return [];
  }
}
