import fs from 'fs-extra';
import path from 'node:path';
import type { Session } from '../session/schema';

function sqlValue(value: string | number | undefined): string {
  if (value === undefined) {
    return 'NULL';
  }

  if (typeof value === 'number') {
    return String(value);
  }

  return `'${value.replaceAll("'", "''")}'`;
}

export function toSqlString(session: Session): string {
  const statements: string[] = [];

  for (const release of session.releases) {
    for (const track of release.tracks) {
      statements.push(
        `INSERT INTO tracks (discogs_release_id, artist, album, year, track_number, title, duration, file_path) VALUES (${[
          sqlValue(release.discogs_release_id),
          sqlValue(release.artist),
          sqlValue(release.album),
          sqlValue(release.year),
          sqlValue(track.track_number),
          sqlValue(track.title),
          sqlValue(track.duration),
          sqlValue(path.join(release.path, track.file))
        ].join(', ')});`
      );
    }
  }

  return statements.join('\n');
}

export async function writeSqlExport(session: Session, filePath: string): Promise<string> {
  await fs.outputFile(filePath, toSqlString(session), 'utf8');
  return filePath;
}