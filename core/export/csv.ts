import fs from 'fs-extra';
import path from 'node:path';
import type { Session } from '../session/schema';

function escapeCell(value: string | number | undefined): string {
  const source = String(value ?? '');
  return `"${source.replaceAll('"', '""')}"`;
}

export function toCsvString(session: Session): string {
  const rows = ['Artist,Album,Year,Track,Title,Duration,Path'];

  for (const release of session.releases) {
    for (const track of release.tracks) {
      rows.push([
        escapeCell(release.artist),
        escapeCell(release.album),
        escapeCell(release.year ?? ''),
        escapeCell(track.track_number),
        escapeCell(track.title),
        escapeCell(track.duration),
        escapeCell(path.join(release.path, track.file))
      ].join(','));
    }
  }

  return rows.join('\n');
}

export async function writeCsvExport(session: Session, filePath: string): Promise<string> {
  await fs.outputFile(filePath, toCsvString(session), 'utf8');
  return filePath;
}