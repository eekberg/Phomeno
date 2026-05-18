import { contextBridge, ipcRenderer } from 'electron';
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

const api = {
  getSession: (): Promise<Session> => ipcRenderer.invoke('session:get'),
  getSessionSummary: (): Promise<SessionSummary> => ipcRenderer.invoke('session:summary'),
  getLibraryEntries: (): Promise<LibraryEntry[]> => ipcRenderer.invoke('library:list'),
  upsertLibraryEntry: (entry: LibraryEntry): Promise<LibraryEntry[]> => ipcRenderer.invoke('library:upsert', entry),
  importLibraryFolder: (): Promise<{ path: string; entries: LibraryEntry[] } | null> => ipcRenderer.invoke('library:import-folder'),
  pickLibraryArtwork: (entryId: string): Promise<LibraryEntry[] | null> => ipcRenderer.invoke('library:pick-artwork', entryId),
  refreshLibraryEntryFromDiscogs: (entryId: string): Promise<LibraryEntry[]> => ipcRenderer.invoke('library:refresh-discogs', entryId),
  fetchLibraryArtworkOnline: (entryId: string): Promise<{ entries: LibraryEntry[]; updated: boolean; sourceUrl?: string }> => ipcRenderer.invoke('library:fetch-artwork', entryId),
  applyLibraryMetadataToFiles: (entryId: string): Promise<{ entries: LibraryEntry[]; renamed: boolean; message: string }> => ipcRenderer.invoke('library:apply-metadata-to-files', entryId),
  rewriteLibraryTags: (entryId: string): Promise<{ entries: LibraryEntry[]; written: boolean; message: string }> => ipcRenderer.invoke('library:rewrite-tags', entryId),
  getDefaultLibraryRoot: (): Promise<string> => ipcRenderer.invoke('app:default-library-root'),
  pickDirectory: (currentPath?: string): Promise<string | null> => ipcRenderer.invoke('app:pick-directory', currentPath),
  revealPath: (target: string): Promise<boolean> => ipcRenderer.invoke('app:reveal-path', target),
  resetSession: (): Promise<Session> => ipcRenderer.invoke('session:reset'),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: (): Promise<{ isMaximized: boolean }> => ipcRenderer.invoke('window:toggle-maximize'),
  getWindowState: (): Promise<{ isMaximized: boolean }> => ipcRenderer.invoke('window:get-state'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window:close'),
  toggleDevTools: (): Promise<void> => ipcRenderer.invoke('window:toggle-devtools'),
  detectDisc: (): Promise<DiscInfo> => ipcRenderer.invoke('disc:detect'),
  detectTools: (): Promise<Array<{ command: string; displayName: string; purpose: 'toc' | 'rip'; available: boolean; version?: string; priority: number; notes?: string; installHint: string }>> => ipcRenderer.invoke('tools:detect'),
  lookupMatches: (disc: DiscInfo, options: RipOptions): Promise<MatchCandidate[]> => ipcRenderer.invoke('metadata:lookup', disc, options),
  searchDiscogs: (query: string, options: RipOptions): Promise<MatchCandidate[]> => ipcRenderer.invoke('discogs:search', query, options?.discogsToken ?? ''),
  fetchDiscogsRelease: (releaseId: number, token: string): Promise<Release | null> => ipcRenderer.invoke('discogs:fetch-release', releaseId, token),
  startRip: (candidate: MatchCandidate, options: RipOptions): Promise<Session> => ipcRenderer.invoke('rip:start', candidate, options),
  exportSession: (format: ExportFormat): Promise<ExportResult> => ipcRenderer.invoke('export:write', format),
  onRipProgress: (listener: (event: RipProgressEvent) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: RipProgressEvent) => listener(payload);
    ipcRenderer.on('rip:progress', wrapped);
    return () => ipcRenderer.removeListener('rip:progress', wrapped);
  },
  onWindowState: (listener: (event: { isMaximized: boolean }) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: { isMaximized: boolean }) => listener(payload);
    ipcRenderer.on('window:state', wrapped);
    return () => ipcRenderer.removeListener('window:state', wrapped);
  }
};

contextBridge.exposeInMainWorld('phomeno', api);