import fs from 'fs-extra';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { SessionSchema, type Release, type Session } from './schema';

export class SessionManager {
  private readonly sessionFilePath: string;
  private currentSession: Session;

  constructor(sessionFilePath: string) {
    this.sessionFilePath = sessionFilePath;
    this.currentSession = this.createEmptySession();
  }

  async initialize(): Promise<Session> {
    if (await fs.pathExists(this.sessionFilePath)) {
      const existing = await fs.readJson(this.sessionFilePath);
      this.currentSession = SessionSchema.parse(existing);
      return this.currentSession;
    }

    this.currentSession = this.createEmptySession();
    await this.save();
    return this.currentSession;
  }

  getSession(): Session {
    return this.currentSession;
  }

  getSummary() {
    return {
      sessionId: this.currentSession.ingestion_session.id,
      createdAt: this.currentSession.ingestion_session.timestamp,
      releaseCount: this.currentSession.releases.length
    };
  }

  async reset(): Promise<Session> {
    this.currentSession = this.createEmptySession();
    await this.save();
    return this.currentSession;
  }

  async appendRelease(release: Release): Promise<Session> {
    this.currentSession = {
      ...this.currentSession,
      releases: [...this.currentSession.releases, release]
    };
    await this.save();
    return this.currentSession;
  }

  getSessionFilePath(): string {
    return this.sessionFilePath;
  }

  private createEmptySession(): Session {
    return {
      ingestion_session: {
        id: randomUUID(),
        timestamp: new Date().toISOString()
      },
      releases: []
    };
  }

  private async save(): Promise<void> {
    await fs.ensureDir(path.dirname(this.sessionFilePath));
    await fs.writeJson(this.sessionFilePath, this.currentSession, { spaces: 2 });
  }
}