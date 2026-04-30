import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const execFileAsync = promisify(execFile);

export async function detectWindowsDrive(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('powershell', [
      '-NoProfile', '-NonInteractive', '-Command',
      'Get-CimInstance Win32_CDROMDrive | Select-Object -First 1 -ExpandProperty Drive'
    ], { timeout: 6000 });
    const letter = stdout.trim();
    return letter || null;
  } catch {
    return null;
  }
}

export interface TocEntry {
  trackNumber: number;
  startFrame: number;
  lengthFrames: number;
}

/**
 * Reads track TOC from .cda shortcut files present on every Windows CD-ROM mount.
 * Each .cda file is a RIFF/CDDA container that holds the exact CD frame offsets.
 */
export async function readWindowsToc(driveLetter: string): Promise<TocEntry[]> {
  try {
    const drivePath = driveLetter.endsWith('\\') ? driveLetter : `${driveLetter}\\`;
    const files = await readdir(drivePath);
    const cdaFiles = files
      .filter((f) => /^Track\d+\.cda$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const tracks: TocEntry[] = [];
    for (const file of cdaFiles) {
      const buf = await readFile(path.join(drivePath, file));
      if (buf.length < 36) continue;
      if (buf.toString('ascii', 0, 4) !== 'RIFF') continue;
      if (buf.toString('ascii', 8, 12) !== 'CDDA') continue;
      tracks.push({
        trackNumber: buf.readUInt16LE(22),
        startFrame: buf.readUInt32LE(28),
        lengthFrames: buf.readUInt32LE(32)
      });
    }
    return tracks;
  } catch {
    return [];
  }
}
