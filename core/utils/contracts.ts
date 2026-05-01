export type AudioFormat = 'mp3' | 'flac';
export type ExportFormat = 'json' | 'csv' | 'sql';

export interface DiscTrack {
  number: number;
  title?: string;
  durationSeconds: number;
  frameOffset?: number;
}

export interface DiscInfo {
  discId: string;
  freedbDiscId?: string;
  driveName: string;
  trackCount: number;
  tracks: DiscTrack[];
  status: 'ready' | 'no-disc';
}

export interface MatchCandidate {
  /** Unique identifier for this candidate (used for UI selection) */
  matchId: string;
  /** Where this match came from */
  source: 'musicbrainz' | 'freedb' | 'discogs';
  score: number;
  discogsReleaseId: number;
  /** MusicBrainz release ID (if known), used for fetching cover art */
  musicBrainzReleaseId?: string;
  title: string;
  artist: string;
  year?: number;
  label?: string;
  country?: string;
  catalogNumber?: string;
  format?: string;
  genre?: string[];
  styles?: string[];
  /** URL to cover art image */
  coverArtUrl?: string;
  notes?: string;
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