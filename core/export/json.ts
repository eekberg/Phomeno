import fs from 'fs-extra';
import path from 'node:path';
import type { Session } from '../session/schema';

export async function writeJsonExport(session: Session, filePath: string): Promise<string> {
  await fs.ensureDir(path.dirname(filePath));
  await fs.writeJson(filePath, session, { spaces: 2 });
  return filePath;
}

export function toJsonString(session: Session): string {
  return JSON.stringify(session, null, 2);
}