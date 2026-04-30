export type AudioFormat = 'mp3' | 'flac';
export type ExportFormat = 'json' | 'csv' | 'sql';

export interface DiscTrack {
  number: number;
  title?: string;
  durationSeconds: number;
}

export interface DiscInfo {
  discId: string;
  driveName: string;
  trackCount: number;
  tracks: DiscTrack[];
  status: 'ready' | 'no-disc';
}

export interface MatchCandidate {
  score: number;
  discogsReleaseId: number;
  title: string;
  artist: string;
  year?: number;
  label?: string;
  genre?: string[];
  tracks: Array<{
    trackNumber: number;
    title: string;
    duration: number;
  }>;
}

export interface RipOptions {
  format: AudioFormat;
  addToDiscogsCollection: boolean;
  libraryRoot: string;
  normalizeFeaturing: boolean;
  keepDiscogsGenres: boolean;
  preferCleanTitles: boolean;
  discogsToken: string;
}

export interface RipProgressEvent {
  phase: 'initializing' | 'ripping' | 'tagging' | 'complete' | 'error';
  message: string;
  progress: number;
}

export interface ExportResult {
  format: ExportFormat;
  filePath: string;
}

export interface SessionSummary {
  sessionId: string;
  createdAt: string;
  releaseCount: number;
}