import type {
  DiscInfo,
  ExportFormat,
  ExportResult,
  MatchCandidate,
  RipOptions,
  RipProgressEvent,
  SessionSummary
} from '../core/utils/contracts';
import type { LibraryEntry } from '../core/library/schema';
import type { Session, Release } from '../core/session/schema';

declare global {
  interface Window {
    dubRipper: {
      getSession(): Promise<Session>;
      getSessionSummary(): Promise<SessionSummary>;
      getLibraryEntries(): Promise<LibraryEntry[]>;
      upsertLibraryEntry(entry: LibraryEntry): Promise<LibraryEntry[]>;
      importLibraryFolder(): Promise<LibraryEntry[] | null>;
      pickLibraryArtwork(entryId: string): Promise<LibraryEntry[] | null>;
      refreshLibraryEntryFromDiscogs(entryId: string): Promise<LibraryEntry[]>;
      fetchLibraryArtworkOnline(entryId: string): Promise<{ entries: LibraryEntry[]; updated: boolean; sourceUrl?: string }>;
      resetSession(): Promise<Session>;
      minimizeWindow(): Promise<void>;
      toggleMaximizeWindow(): Promise<{ isMaximized: boolean }>;
      getWindowState(): Promise<{ isMaximized: boolean }>;
      closeWindow(): Promise<void>;
      toggleDevTools(): Promise<void>;
      detectDisc(): Promise<DiscInfo>;
      lookupMatches(disc: DiscInfo, options: RipOptions): Promise<MatchCandidate[]>;
      searchDiscogs(query: string, options: RipOptions): Promise<MatchCandidate[]>;
      fetchDiscogsRelease(releaseId: number, token: string): Promise<Release | null>;
      startRip(candidate: MatchCandidate, options: RipOptions): Promise<Session>;
      exportSession(format: ExportFormat): Promise<ExportResult>;
      onRipProgress(listener: (event: RipProgressEvent) => void): () => void;
      onWindowState(listener: (event: { isMaximized: boolean }) => void): () => void;
    };
  }
}

export {};