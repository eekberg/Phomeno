import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface TocEntry {
  trackNumber: number;
  startFrame: number;
  lengthFrames: number;
}

export async function detectMacDrive(): Promise<string | null> {
  try {
    // ioreg lists IOCDMedia entries which represent mounted CDs
    const { stdout } = await execFileAsync('ioreg', ['-l', '-n', 'IOCDMedia', '-r', '-c', 'IOCDMedia'], { timeout: 6000 });
    const match = /"BSD Name"\s*=\s*"(\w+)"/.exec(stdout);
    if (match) return `/dev/r${match[1]}`;
    return null;
  } catch {
    return null;
  }
}

export async function readMacToc(devicePath: string): Promise<TocEntry[]> {
  // drutil toc prints track start times in MM:SS:FF (minute/second/frame)
  try {
    const { stdout } = await execFileAsync('drutil', ['toc'], { timeout: 8000 });
    const lines = stdout.split('\n');
    const raw: Array<{ trackNumber: number; startFrame: number }> = [];
    let leadOutFrame = 0;

    for (const line of lines) {
      // Track lines: "  1.  Audio  00:02:00  ..."
      const trackMatch = /^\s+(\d+)\.\s+Audio\s+(\d+):(\d+):(\d+)/.exec(line);
      if (trackMatch) {
        const mm = parseInt(trackMatch[2], 10);
        const ss = parseInt(trackMatch[3], 10);
        const ff = parseInt(trackMatch[4], 10);
        raw.push({ trackNumber: parseInt(trackMatch[1], 10), startFrame: mm * 60 * 75 + ss * 75 + ff });
      }
      // Lead-out line: "  Leadout  ..."
      const leadMatch = /^\s+Leadout\s+(\d+):(\d+):(\d+)/.exec(line);
      if (leadMatch) {
        const mm = parseInt(leadMatch[1], 10);
        const ss = parseInt(leadMatch[2], 10);
        const ff = parseInt(leadMatch[3], 10);
        leadOutFrame = mm * 60 * 75 + ss * 75 + ff;
      }
    }

    return raw.map((t, i) => ({
      trackNumber: t.trackNumber,
      startFrame: t.startFrame,
      lengthFrames: (raw[i + 1]?.startFrame ?? leadOutFrame) - t.startFrame
    }));
  } catch {
    return [];
  }
  void devicePath;
}
