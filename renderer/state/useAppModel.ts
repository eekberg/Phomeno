import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '../../core/session/schema';
import type {
  DiscInfo,
  ExportFormat,
  ExportResult,
  MatchCandidate,
  RipOptions,
  RipProgressEvent,
  SessionSummary
} from '../../core/utils/contracts';
import type { LibraryEntry } from '../../core/library/schema';
import type { Release } from '../../core/session/schema';
import { demoDisc, demoMatches } from '../../core/utils/demoData';

type Stage = 'insert' | 'match' | 'rip' | 'export';
type LibrarySaveState = {
  entryId: string | null;
  status: 'idle' | 'saving' | 'saved' | 'error';
  message: string | null;
};

const ripOptionsStorageKey = 'phomeno.rip-options';
const libraryStorageKey = 'phomeno.library';

function toLibraryEntry(release: Release): LibraryEntry {
  return {
    ...release,
    id: `${release.discogs_release_id}-${release.artist}-${release.album}`,
    artworkSeed: `${release.artist}-${release.album}`
  };
}

function mergeLibraryEntries(currentEntries: LibraryEntry[], incomingReleases: Release[]): LibraryEntry[] {
  const merged = [...currentEntries];

  for (const release of incomingReleases) {
    if (merged.some((entry) => entry.discogs_release_id === release.discogs_release_id && entry.path === release.path)) {
      continue;
    }

    merged.unshift(toLibraryEntry(release));
  }

  return merged;
}

const defaultOptions: RipOptions = {
  format: 'mp3',
  addToDiscogsCollection: false,
  // Resolved at runtime from the OS (Electron app.getPath('music')); empty
  // string means "not yet known" — the model fills it in on first load.
  libraryRoot: '',
  normalizeFeaturing: true,
  keepDiscogsGenres: true,
  preferCleanTitles: true,
  discogsToken: ''
};

export function useAppModel() {
  const bridge = window.phomeno;
  const bridgeAvailable = typeof bridge !== 'undefined';
  const [stage, setStage] = useState<Stage>('insert');
  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [disc, setDisc] = useState<DiscInfo | null>(null);
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [options, setOptions] = useState<RipOptions>(defaultOptions);
  const [progress, setProgress] = useState<RipProgressEvent | null>(null);
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [libraryEntries, setLibraryEntries] = useState<LibraryEntry[]>([]);
  const [librarySaveState, setLibrarySaveState] = useState<LibrarySaveState>({
    entryId: null,
    status: 'idle',
    message: null
  });
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const librarySaveTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (bridgeAvailable) {
      void bridge.getLibraryEntries().then(setLibraryEntries).catch(() => {
        setLibraryEntries([]);
      });
      return;
    }

    try {
      const savedLibrary = window.localStorage.getItem(libraryStorageKey);
      if (savedLibrary) {
        const parsed = JSON.parse(savedLibrary) as LibraryEntry[];
        // Strip any previously seeded demo entries (IDs 2001001–2001003)
        const demoIds = new Set([2001001, 2001002, 2001003]);
        const real = parsed.filter((e) => !demoIds.has(e.discogs_release_id));
        if (real.length !== parsed.length) {
          window.localStorage.setItem(libraryStorageKey, JSON.stringify(real));
        }
        setLibraryEntries(real);
        return;
      }
    } catch {
      window.localStorage.removeItem(libraryStorageKey);
    }

    setLibraryEntries([]);
  }, [bridge, bridgeAvailable]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let restored: Partial<RipOptions> = {};
      try {
        const savedOptions = window.localStorage.getItem(ripOptionsStorageKey);
        if (savedOptions) {
          restored = JSON.parse(savedOptions);
        }
      } catch {
        window.localStorage.removeItem(ripOptionsStorageKey);
      }

      let libraryRoot = restored.libraryRoot && restored.libraryRoot.length > 0
        ? restored.libraryRoot
        : '';

      // Migrate stale Windows-shaped default seen in earlier versions.
      if (libraryRoot === 'C:/Users/Public/Music/DubRipper Library') {
        libraryRoot = '';
      }

      if (!libraryRoot && bridgeAvailable) {
        try {
          libraryRoot = await bridge.getDefaultLibraryRoot();
        } catch {
          libraryRoot = '';
        }
      }

      if (cancelled) return;

      setOptions({
        ...defaultOptions,
        ...restored,
        libraryRoot
      });
      setOptionsLoaded(true);
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!optionsLoaded) {
      return;
    }
    window.localStorage.setItem(ripOptionsStorageKey, JSON.stringify(options));
  }, [options, optionsLoaded]);

  useEffect(() => {
    if (bridgeAvailable) {
      return;
    }

    window.localStorage.setItem(libraryStorageKey, JSON.stringify(libraryEntries));
  }, [bridgeAvailable, libraryEntries]);

  useEffect(() => () => {
    Object.values(librarySaveTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
  }, []);

  useEffect(() => {
    let disposed = false;

    if (!bridgeAvailable) {
      setSession({
        ingestion_session: {
          id: 'preview-mode',
          timestamp: new Date().toISOString()
        },
        releases: []
      });
      setSummary({
        sessionId: 'preview-mode',
        createdAt: new Date().toISOString(),
        releaseCount: 0
      });
      return () => {
        disposed = true;
      };
    }

    const loadInitialState = async () => {
      try {
        const [loadedSession, loadedSummary] = await Promise.all([
          bridge.getSession(),
          bridge.getSessionSummary()
        ]);

        if (!disposed) {
          setSession(loadedSession);
          setSummary(loadedSummary);
          if (loadedSession.releases.length > 0) {
            setStage('export');
          }
        }
      } catch (loadError) {
        if (!disposed) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to initialize the app state.');
        }
      }
    };

    void loadInitialState();
    const unsubscribe = bridge.onRipProgress((event) => {
      setProgress(event);
      if (event.phase === 'complete') {
        setStage('export');
        setIsBusy(false);
      }
      if (event.phase === 'error') {
        setError(event.message);
        setIsBusy(false);
      }
    });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [bridge, bridgeAvailable]);

  useEffect(() => {
    if (!session?.releases.length) {
      return;
    }

    if (bridgeAvailable) {
      void bridge.getLibraryEntries().then(setLibraryEntries).catch(() => undefined);
      return;
    }

    setLibraryEntries((currentEntries) => mergeLibraryEntries(currentEntries, session.releases));
  }, [bridge, bridgeAvailable, session]);

  const selectedCandidate = useMemo(
    () => matches.find((match) => match.matchId === selectedMatchId) ?? null,
    [matches, selectedMatchId]
  );

  const detectDisc = async () => {
    setIsBusy(true);
    setError(null);
    setProgress(null);

    try {
      const detectedDisc = bridgeAvailable ? await bridge.detectDisc() : demoDisc;
      const detectedMatches = bridgeAvailable ? await bridge.lookupMatches(detectedDisc, options) : demoMatches;
      setDisc(detectedDisc);

      startTransition(() => {
        setMatches(detectedMatches);
        setStage('match');
      });

      // Auto-select the first match and fetch its tracklist
      if (detectedMatches[0]) {
        await selectMatch(detectedMatches[0].matchId, detectedMatches);
      }
    } catch (detectError) {
      setError(detectError instanceof Error ? detectError.message : 'Disc detection failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const selectMatch = async (matchId: string, matchList?: MatchCandidate[]) => {
    setSelectedMatchId(matchId);

    const source = matchList ?? matches;
    const match = source.find((m) => m.matchId === matchId);
    if (!match) {
      return;
    }

    // If this match has a Discogs release ID and no tracks yet, fetch full Discogs metadata
    if (
      bridgeAvailable &&
      options.discogsToken &&
      match.discogsReleaseId > 0 &&
      match.tracks.length === 0
    ) {
      try {
        const release = await bridge.fetchDiscogsRelease(match.discogsReleaseId, options.discogsToken);
        if (release) {
          setMatches((currentMatches) =>
            currentMatches.map((m) =>
              m.matchId === matchId
                ? {
                    ...m,
                    tracks: release.tracks.map((t) => ({
                      trackNumber: t.track_number,
                      title: t.title,
                      duration: t.duration
                    }))
                  }
                : m
            )
          );
        }
      } catch (fetchError) {
        console.error('Failed to fetch Discogs tracklist:', fetchError);
      }
    }
  };

  const useManualCandidate = (candidate: MatchCandidate) => {
    setMatches((current) => {
      const exists = current.some((m) => m.matchId === candidate.matchId);
      return exists
        ? current.map((m) => (m.matchId === candidate.matchId ? candidate : m))
        : [candidate, ...current];
    });
    setSelectedMatchId(candidate.matchId);
    setStage('match');
  };

  const ripUnknownDisc = () => {
    const sourceDisc = disc ?? (bridgeAvailable ? null : demoDisc);
    if (!sourceDisc) {
      setError('Detect a disc before ripping without identification.');
      return;
    }

    const placeholder: MatchCandidate = {
      matchId: `unknown:${sourceDisc.discId}`,
      source: 'discogs',
      score: 0,
      discogsReleaseId: 0,
      title: 'Unknown Album',
      artist: 'Unknown Artist',
      tracks: sourceDisc.tracks.map((track) => ({
        trackNumber: track.number,
        title: track.title && track.title.trim().length > 0 ? track.title : `Track ${track.number}`,
        duration: track.durationSeconds
      }))
    };

    useManualCandidate(placeholder);
  };

  const startRip = async () => {
    if (!selectedCandidate) {
      setError('Select a release before starting the rip.');
      return;
    }

    setError(null);
    setIsBusy(true);
    setStage('rip');

    try {
      if (!bridgeAvailable) {
        const previewSession: Session = {
          ingestion_session: {
            id: session?.ingestion_session.id ?? 'preview-mode',
            timestamp: session?.ingestion_session.timestamp ?? new Date().toISOString()
          },
          releases: [
            ...(session?.releases ?? []),
            {
              discogs_release_id: selectedCandidate.discogsReleaseId,
              artist: selectedCandidate.artist,
              album: selectedCandidate.title,
              year: selectedCandidate.year,
              label: selectedCandidate.label,
              genre: selectedCandidate.genre,
              path: `${options.libraryRoot}/${selectedCandidate.artist}/${selectedCandidate.title}`,
              tracks: selectedCandidate.tracks.map((track) => ({
                track_number: track.trackNumber,
                title: track.title,
                duration: track.duration,
                file: `${String(track.trackNumber).padStart(2, '0')} - ${track.title}.${options.format}`
              }))
            }
          ]
        };

        setProgress({ phase: 'complete', message: 'Preview mode completed a simulated rip.', progress: 100 });
        setSession(previewSession);
        setSummary({
          sessionId: previewSession.ingestion_session.id,
          createdAt: previewSession.ingestion_session.timestamp,
          releaseCount: previewSession.releases.length
        });
        setIsBusy(false);
        setStage('export');
        return;
      }

      const updatedSession = await bridge.startRip(selectedCandidate, options);
      const updatedSummary = await bridge.getSessionSummary();
      setSession(updatedSession);
      setSummary(updatedSummary);
    } catch (ripError) {
      setError(ripError instanceof Error ? ripError.message : 'Rip pipeline failed.');
      setIsBusy(false);
    }
  };

  const exportSession = async (format: ExportFormat) => {
    setIsBusy(true);
    setError(null);

    try {
      const result = bridgeAvailable
        ? await bridge.exportSession(format)
        : {
            format,
            filePath: `preview://${format}/session.${format}`
          };
      setLastExport(result);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Export failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const resetSession = async () => {
    setIsBusy(true);
    setError(null);

    try {
      if (!bridgeAvailable) {
        const resetSessionState: Session = {
          ingestion_session: {
            id: 'preview-mode',
            timestamp: new Date().toISOString()
          },
          releases: []
        };

        setSession(resetSessionState);
        setSummary({
          sessionId: resetSessionState.ingestion_session.id,
          createdAt: resetSessionState.ingestion_session.timestamp,
          releaseCount: 0
        });
        setDisc(null);
        setMatches([]);
        setSelectedMatchId(null);
        setProgress(null);
        setLastExport(null);
        setStage('insert');
        setIsBusy(false);
        return;
      }

      const reset = await bridge.resetSession();
      const resetSummary = await bridge.getSessionSummary();
      setSession(reset);
      setSummary(resetSummary);
      setDisc(null);
      setMatches([]);
      setSelectedMatchId(null);
      setProgress(null);
      setLastExport(null);
      setStage('insert');
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Session reset failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const updateLibraryEntry = (entryId: string, updater: (entry: LibraryEntry) => LibraryEntry) => {
    let nextEntry: LibraryEntry | null = null;

    setLibraryEntries((currentEntries) =>
      currentEntries.map((entry) => {
        if (entry.id !== entryId) {
          return entry;
        }

        nextEntry = updater(entry);
        return nextEntry;
      })
    );

    if (!nextEntry) {
      return;
    }

    if (!bridgeAvailable) {
      setLibrarySaveState({
        entryId,
        status: 'saved',
        message: 'Saved in preview mode only.'
      });
      return;
    }

    window.clearTimeout(librarySaveTimersRef.current[entryId]);
    setLibrarySaveState({
      entryId,
      status: 'saving',
      message: 'Saving changes to files...'
    });

    librarySaveTimersRef.current[entryId] = window.setTimeout(() => {
      void bridge.upsertLibraryEntry(nextEntry)
        .then((savedEntries) => {
          setLibraryEntries(savedEntries);
          setLibrarySaveState({
            entryId,
            status: 'saved',
            message: 'Saved to MP3 tags and library index.'
          });
        })
        .catch(async (saveError) => {
          const fallbackEntries = await bridge.getLibraryEntries().catch(() => null);
          if (fallbackEntries) {
            setLibraryEntries(fallbackEntries);
          }

          setLibrarySaveState({
            entryId,
            status: 'error',
            message: saveError instanceof Error ? saveError.message : 'Could not save metadata changes.'
          });
        })
        .finally(() => {
          delete librarySaveTimersRef.current[entryId];
        });
    }, 450);
  };

  const pickLibraryArtwork = async (entryId: string) => {
    if (!bridgeAvailable) {
      return;
    }

    const nextEntries = await bridge.pickLibraryArtwork(entryId);
    if (nextEntries) {
      setLibraryEntries(nextEntries);
    }
  };

  const importLibraryFolder = async () => {
    if (!bridgeAvailable) {
      return;
    }

    const result = await bridge.importLibraryFolder();
    if (result) {
      setLibraryEntries(result.entries);
      // The chosen folder becomes the library root: rips will be written here
      // and any audio already inside is now indexed.
      setOptions((current) => ({ ...current, libraryRoot: result.path }));
    }
  };

  const refreshLibraryEntryFromDiscogs = async (entryId: string) => {
    if (!bridgeAvailable) {
      return;
    }

    const nextEntries = await bridge.refreshLibraryEntryFromDiscogs(entryId);
    setLibraryEntries(nextEntries);
  };

  const clearLibrarySaveState = () => {
    setLibrarySaveState({ entryId: null, status: 'idle', message: null });
  };

  const changeLibraryRoot = async () => {
    if (!bridgeAvailable) {
      return;
    }
    try {
      const picked = await bridge.pickDirectory(options.libraryRoot || undefined);
      if (picked) {
        setOptions({ ...options, libraryRoot: picked });
      }
    } catch (err) {
      console.error('Failed to pick library directory', err);
    }
  };

  const revealLibraryRoot = async () => {
    if (!bridgeAvailable || !options.libraryRoot) {
      return;
    }
    try {
      await bridge.revealPath(options.libraryRoot);
    } catch (err) {
      console.error('Failed to reveal library directory', err);
    }
  };

  const fetchLibraryArtworkOnline = async (entryId: string) => {
    if (!bridgeAvailable) {
      return;
    }

    setLibrarySaveState({ entryId, status: 'saving', message: 'Searching for cover art online…' });
    try {
      const result = await bridge.fetchLibraryArtworkOnline(entryId);
      setLibraryEntries(result.entries);
      setLibrarySaveState({
        entryId,
        status: result.updated ? 'saved' : 'error',
        message: result.updated
          ? 'Cover art downloaded and embedded.'
          : 'No cover art found online for this release.'
      });
    } catch (err) {
      setLibrarySaveState({
        entryId,
        status: 'error',
        message: err instanceof Error ? err.message : 'Failed to fetch cover art.'
      });
    }
  };
  const applyLibraryMetadataToFiles = async (entryId: string) => {
    if (!bridgeAvailable) {
      return;
    }

    // CRITICAL: if there's a pending debounced auto-save for this entry, the
    // stored 'next entry' still has the OLD path. If it fires after the
    // rename, upsertEntry will overwrite the freshly-renamed entry and write
    // a sidecar back into the old folder (re-creating it). Flush it now.
    const pendingTimer = librarySaveTimersRef.current[entryId];
    if (pendingTimer) {
      window.clearTimeout(pendingTimer);
      delete librarySaveTimersRef.current[entryId];
      const pending = libraryEntries.find((entry) => entry.id === entryId);
      if (pending) {
        try {
          await bridge.upsertLibraryEntry(pending);
        } catch (err) {
          console.warn('Pre-rename flush failed', err);
        }
      }
    }

    setLibrarySaveState({ entryId, status: 'saving', message: 'Renaming files and folder…' });
    try {
      const result = await bridge.applyLibraryMetadataToFiles(entryId);
      setLibraryEntries(result.entries);
      setLibrarySaveState({
        entryId,
        status: result.renamed ? 'saved' : 'idle',
        message: result.message
      });
    } catch (err) {
      setLibrarySaveState({
        entryId,
        status: 'error',
        message: err instanceof Error ? err.message : 'Failed to rename files.'
      });
    }
  };

  const rewriteLibraryTags = async (entryId: string) => {
    if (!bridgeAvailable) {
      return;
    }

    setLibrarySaveState({ entryId, status: 'saving', message: 'Rewriting MP3 tags…' });
    try {
      const result = await bridge.rewriteLibraryTags(entryId);
      setLibraryEntries(result.entries);
      setLibrarySaveState({
        entryId,
        status: result.written ? 'saved' : 'error',
        message: result.message
      });
    } catch (err) {
      setLibrarySaveState({
        entryId,
        status: 'error',
        message: err instanceof Error ? err.message : 'Failed to rewrite tags.'
      });
    }
  };

  return {
    stage,
    bridgeAvailable,
    session,
    summary,
    disc,
    matches,
    selectedMatchId,
    selectedCandidate,
    options,
    progress,
    lastExport,
    libraryEntries,
    librarySaveState,
    isBusy,
    error,
    selectMatch,
    useManualCandidate,
    ripUnknownDisc,
    setOptions,
    detectDisc,
    startRip,
    exportSession,
    resetSession,
    updateLibraryEntry,
    importLibraryFolder,
    pickLibraryArtwork,
    refreshLibraryEntryFromDiscogs,
    fetchLibraryArtworkOnline,
    applyLibraryMetadataToFiles,
    rewriteLibraryTags,
    clearLibrarySaveState,
    changeLibraryRoot,
    revealLibraryRoot
  };
}