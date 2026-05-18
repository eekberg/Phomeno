import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlay, faPause } from '@fortawesome/free-solid-svg-icons';
import type { LibraryEntry } from '../../core/library/schema';
import type { PlayerState } from '../state/usePlayerState';
import { initialsFor, artworkStyle, artworkSource } from '../utils/library';

type LibraryGroupMode = 'album' | 'artist';

type LibraryBrowseGroup = {
  id: string;
  mode: LibraryGroupMode;
  title: string;
  subtitle: string;
  artworkPath?: string;
  artworkSeed: string;
  trackCount: number;
  entryCount: number;
  entries: LibraryEntry[];
};

interface LibraryViewProps {
  entries: LibraryEntry[];
  bridgeAvailable: boolean;
  libraryRoot: string;
  saveState: {
    entryId: string | null;
    status: 'idle' | 'saving' | 'saved' | 'error';
    message: string | null;
  };
  onUpdateEntry: (entryId: string, updater: (entry: LibraryEntry) => LibraryEntry) => void;
  onImportFolder: () => void | Promise<void>;
  onPickArtwork: (entryId: string) => void | Promise<void>;
  onFetchArtworkOnline: (entryId: string) => void | Promise<void>;
  onApplyMetadataToFiles: (entryId: string) => void | Promise<void>;
  onClearSaveState: () => void;
  onRefreshFromDiscogs: (entryId: string) => void | Promise<void>;
  onChangeLibraryRoot: () => void | Promise<void>;
  onRevealLibraryRoot: () => void | Promise<void>;
  player: PlayerState;
}

function buildBrowseGroups(entries: LibraryEntry[], groupMode: LibraryGroupMode): LibraryBrowseGroup[] {
  const groups = entries.reduce<Map<string, LibraryBrowseGroup>>((accumulator, entry) => {
    const groupId = groupMode === 'album'
      ? `album:${entry.artist}::${entry.album}`
      : `artist:${entry.artist}`;
    const existing = accumulator.get(groupId);

    if (existing) {
      existing.entries.push(entry);
      existing.entryCount += 1;
      existing.trackCount += entry.tracks.length;
      if (!existing.artworkPath && entry.artworkPath) {
        existing.artworkPath = entry.artworkPath;
      }
      return accumulator;
    }

    accumulator.set(groupId, {
      id: groupId,
      mode: groupMode,
      title: groupMode === 'album' ? entry.album : entry.artist,
      subtitle: groupMode === 'album' ? entry.artist : '',
      artworkPath: entry.artworkPath,
      artworkSeed: entry.artworkSeed,
      trackCount: entry.tracks.length,
      entryCount: 1,
      entries: [entry]
    });

    return accumulator;
  }, new Map());

  return [...groups.values()]
    .map((group) => ({
      ...group,
      subtitle: group.mode === 'artist'
        ? `${new Set(group.entries.map((entry) => entry.album)).size} release${new Set(group.entries.map((entry) => entry.album)).size === 1 ? '' : 's'}`
        : group.subtitle
    }))
    .sort((left, right) => left.title.localeCompare(right.title));
}

export function LibraryView({ entries, bridgeAvailable, libraryRoot, saveState, onUpdateEntry, onImportFolder, onPickArtwork, onFetchArtworkOnline, onApplyMetadataToFiles, onRefreshFromDiscogs, onClearSaveState, onChangeLibraryRoot, onRevealLibraryRoot, player }: LibraryViewProps) {
  const [groupMode, setGroupMode] = useState<LibraryGroupMode>('album');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(entries[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [draft, setDraft] = useState<LibraryEntry | null>(null);
  // Free-text buffers for comma-separated list fields. We can't derive these
  // from the parsed array on every keystroke because intermediate states like
  // "rock," or "rock, " would collapse back to "rock" and swallow the comma.
  const [genresInput, setGenresInput] = useState('');
  const [stylesInput, setStylesInput] = useState('');

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return entries;
    }

    return entries.filter((entry) =>
      [entry.artist, entry.album, entry.label ?? '', ...(entry.genre ?? []), ...entry.tracks.map((track) => track.title)]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [entries, search]);

  const browseGroups = useMemo(() => buildBrowseGroups(filteredEntries, groupMode), [filteredEntries, groupMode]);

  useEffect(() => {
    if (!selectedGroupId && browseGroups[0]) {
      setSelectedGroupId(browseGroups[0].id);
      return;
    }

    if (selectedGroupId && !browseGroups.some((group) => group.id === selectedGroupId)) {
      setSelectedGroupId(browseGroups[0]?.id ?? null);
    }
  }, [browseGroups, selectedGroupId]);

  const selectedGroup = browseGroups.find((group) => group.id === selectedGroupId) ?? browseGroups[0] ?? null;

  useEffect(() => {
    if (!selectedGroup) {
      setSelectedEntryId(null);
      return;
    }

    if (!selectedEntryId || !selectedGroup.entries.some((entry) => entry.id === selectedEntryId)) {
      setSelectedEntryId(selectedGroup.entries[0]?.id ?? null);
    }
  }, [selectedEntryId, selectedGroup]);

  useEffect(() => {
    setIsEditingDetails(false);
    setCoverPickerOpen(false);
    setDraft(null);
    setGenresInput('');
    setStylesInput('');
    onClearSaveState();
  }, [selectedEntryId, selectedGroupId]);

  const selectedEntry = selectedGroup?.entries.find((entry) => entry.id === selectedEntryId)
    ?? selectedGroup?.entries[0]
    ?? null;
  const selectedSaveState = selectedEntry && saveState.entryId === selectedEntry.id ? saveState : null;

  // While editing we mutate a local draft so re-grouping doesn't fire on every keystroke.
  // The draft is committed back to the store on Done (or when an action like Refresh requires it).
  const editableEntry = isEditingDetails && draft ? draft : selectedEntry;

  const parseList = (raw: string): string[] =>
    raw.split(',').map((value) => value.trim()).filter(Boolean);

  const beginEdit = () => {
    if (!selectedEntry) return;
    setDraft({
      ...selectedEntry,
      genre: selectedEntry.genre ? [...selectedEntry.genre] : undefined,
      styles: selectedEntry.styles ? [...selectedEntry.styles] : undefined,
      tracks: selectedEntry.tracks.map((track) => ({ ...track }))
    });
    setGenresInput((selectedEntry.genre ?? []).join(', '));
    setStylesInput((selectedEntry.styles ?? []).join(', '));
    setIsEditingDetails(true);
  };

  const commitEdit = () => {
    if (draft && selectedEntry) {
      const snapshot: LibraryEntry = {
        ...draft,
        genre: parseList(genresInput),
        styles: parseList(stylesInput)
      };
      onUpdateEntry(selectedEntry.id, () => snapshot);
    }
    setDraft(null);
    setGenresInput('');
    setStylesInput('');
    setIsEditingDetails(false);
    onClearSaveState();
  };

  const updateDraft = (updater: (entry: LibraryEntry) => LibraryEntry) => {
    setDraft((current) => (current ? updater(current) : current));
  };

  return (
    <div className="view-stack">
      <section className="library-layout">
        <section className="panel library-grid-panel">
          <div className="panel__header panel__header--stacked">
            <div className="panel__header-row">
              <div>
                <div className="eyebrow">
                  {libraryRoot ? (
                    <button
                      type="button"
                      className="library-root-inline"
                      title={`Open ${libraryRoot}`}
                      disabled={!bridgeAvailable}
                      onClick={() => onRevealLibraryRoot()}
                    >
                      {libraryRoot}
                    </button>
                  ) : (
                    'No library folder set'
                  )}
                </div>
                <h2>{groupMode === 'album' ? 'Albums in the library' : 'Artists in the library'}</h2>
              </div>
              <button
                className="button button--primary"
                type="button"
                disabled={!bridgeAvailable}
                onClick={() => onImportFolder()}
                title="Choose the folder DubRipper should use as its library. Any audio already inside will be imported, and future rips will be saved here."
              >
                {libraryRoot ? 'Change library folder…' : 'Choose library folder…'}
              </button>
            </div>
            <div className="panel__header-row library-toolbar">
              <label className="field library-search-field">
                <span>Search</span>
                <input
                  type="text"
                  value={search}
                  placeholder="Artist, album, track…"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <div className="segmented-control" role="tablist" aria-label="Library grouping">
                <button
                  className={`segmented-control__button${groupMode === 'album' ? ' segmented-control__button--active' : ''}`}
                  type="button"
                  onClick={() => setGroupMode('album')}
                >
                  Albums
                </button>
                <button
                  className={`segmented-control__button${groupMode === 'artist' ? ' segmented-control__button--active' : ''}`}
                  type="button"
                  onClick={() => setGroupMode('artist')}
                >
                  Artists
                </button>
              </div>
            </div>
          </div>

          <div className="library-grid">
            {browseGroups.map((group) => (
              <button
                key={group.id}
                type="button"
                className={`library-card${selectedGroup?.id === group.id ? ' library-card--active' : ''}`}
                onClick={() => setSelectedGroupId(group.id)}
              >
                {artworkSource(group) ? (
                  <img className="library-card__art library-card__art--image" src={artworkSource(group) ?? ''} alt={`${group.title} artwork`} />
                ) : (
                  <div className="library-card__art" style={artworkStyle(group.artworkSeed)}>
                    <span>{initialsFor(group.title)}</span>
                  </div>
                )}
                <strong>{group.title}</strong>
                <span>{group.subtitle}</span>
                <small>{group.entryCount} item{group.entryCount === 1 ? '' : 's'} · {group.trackCount} tracks</small>
              </button>
            ))}
          </div>
        </section>

        <section className="panel library-editor-panel">
          {selectedGroup && selectedEntry ? (
            <>
              <div className={`library-editor__hero${isEditingDetails ? ' library-editor__hero--editing' : ''}`}>
                <button
                  type="button"
                  className={`library-editor__cover${isEditingDetails ? ' library-editor__cover--editable' : ''}`}
                  onClick={() => isEditingDetails && bridgeAvailable && setCoverPickerOpen(true)}
                  disabled={!isEditingDetails}
                  aria-label={isEditingDetails ? 'Change cover art' : `${editableEntry.album} cover art`}
                  title={isEditingDetails ? 'Click to change cover art' : undefined}
                >
                  {artworkSource(editableEntry) ? (
                    <img
                      className="library-editor__art library-editor__art--image"
                      src={artworkSource(editableEntry) ?? ''}
                      alt={`${editableEntry.album} cover`}
                    />
                  ) : (
                    <div className="library-editor__art" style={artworkStyle(editableEntry.artworkSeed)}>
                      <span>{initialsFor(editableEntry.album)}</span>
                    </div>
                  )}
                  {isEditingDetails ? <span className="library-editor__cover-overlay">Change cover</span> : null}
                </button>

                <div className="library-editor__meta">
                  <div className="eyebrow">Release</div>

                  {isEditingDetails ? (
                    <input
                      className="library-editor__inline-input library-editor__inline-input--album"
                      type="text"
                      value={editableEntry.album}
                      placeholder="Album title"
                      aria-label="Album title"
                      onChange={(event) =>
                        updateDraft((entry) => ({ ...entry, album: event.target.value }))
                      }
                    />
                  ) : (
                    <h2>{editableEntry.album}</h2>
                  )}

                  <div className="library-editor__summary">
                    {isEditingDetails ? (
                      <div className="library-editor__artist-row">
                        <input
                          className="library-editor__inline-input library-editor__inline-input--artist"
                          type="text"
                          value={editableEntry.artist}
                          placeholder="Artist"
                          aria-label="Artist"
                          onChange={(event) =>
                            updateDraft((entry) => ({ ...entry, artist: event.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="button button--ghost library-editor__various-btn"
                          title="Mark this album as a compilation. Use per-track artist fields below for each song."
                          onClick={() =>
                            updateDraft((entry) => ({ ...entry, artist: 'Various Artists' }))
                          }
                        >
                          Various Artists
                        </button>
                      </div>
                    ) : (
                      <div className="library-editor__headline">{editableEntry.artist}</div>
                    )}

                    <div className="library-editor__facts">
                      {isEditingDetails ? (
                        <input
                          className="library-editor__inline-input library-editor__inline-input--year"
                          type="number"
                          value={editableEntry.year ?? ''}
                          placeholder="Year"
                          aria-label="Year"
                          onChange={(event) =>
                            updateDraft((entry) => ({
                              ...entry,
                              year: event.target.value ? Number(event.target.value) : undefined
                            }))
                          }
                        />
                      ) : (
                        <span>{editableEntry.year ?? 'Unknown year'}</span>
                      )}

                      {isEditingDetails ? (
                        <input
                          className="library-editor__inline-input library-editor__inline-input--label"
                          type="text"
                          value={editableEntry.label ?? ''}
                          placeholder="Label"
                          aria-label="Label"
                          onChange={(event) =>
                            updateDraft((entry) => ({
                              ...entry,
                              label: event.target.value || undefined
                            }))
                          }
                        />
                      ) : editableEntry.label ? (
                        <span>{editableEntry.label}</span>
                      ) : null}

                      {isEditingDetails ? (
                        <input
                          className="library-editor__inline-input library-editor__inline-input--genres"
                          type="text"
                          value={genresInput}
                          placeholder="Genres (comma separated)"
                          aria-label="Genres"
                          onChange={(event) => setGenresInput(event.target.value)}
                        />
                      ) : (
                        (editableEntry.genre ?? []).map((genre) => <span key={genre}>{genre}</span>)
                      )}
                    </div>
                  </div>

                  {selectedSaveState?.message ? (
                    <div
                      className={`library-save-state library-save-state--${selectedSaveState.status}`}
                      role={selectedSaveState.status === 'error' ? 'alert' : 'status'}
                    >
                      {selectedSaveState.message}
                    </div>
                  ) : null}

                  <div className="button-row button-row--left">
                    <button
                      className={`button${isEditingDetails ? ' button--primary' : ''}`}
                      type="button"
                      onClick={() => (isEditingDetails ? commitEdit() : beginEdit())}
                    >
                      {isEditingDetails ? 'Done' : 'Edit'}
                    </button>
                    {isEditingDetails ? (
                      <>
                        <button
                          className="button"
                          type="button"
                          disabled={!bridgeAvailable || !selectedEntry.discogs_release_id}
                          onClick={() => {
                            commitEdit();
                            onRefreshFromDiscogs(selectedEntry.id);
                          }}
                          title={
                            selectedEntry.discogs_release_id
                              ? 'Re-fetch metadata from Discogs'
                              : 'No Discogs release linked to this entry'
                          }
                        >
                          Refresh from Discogs
                        </button>
                        <button
                          className="button"
                          type="button"
                          disabled={!bridgeAvailable}
                          onClick={() => {
                            commitEdit();
                            onApplyMetadataToFiles(selectedEntry.id);
                          }}
                          title="Rename folder and files to match the current metadata"
                        >
                          Apply to files
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              {isEditingDetails ? (
                <details className="library-editor__advanced">
                  <summary>Advanced metadata</summary>
                  <div className="library-editor__advanced-grid">
                    <label className="field">
                      <span>Catalog #</span>
                      <input
                        type="text"
                        value={editableEntry.catalog_number ?? ''}
                        onChange={(event) =>
                          updateDraft((entry) => ({
                            ...entry,
                            catalog_number: event.target.value || undefined
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Country</span>
                      <input
                        type="text"
                        value={editableEntry.country ?? ''}
                        onChange={(event) =>
                          updateDraft((entry) => ({
                            ...entry,
                            country: event.target.value || undefined
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Format</span>
                      <input
                        type="text"
                        value={editableEntry.format ?? ''}
                        placeholder="e.g. CD, Album, Reissue"
                        onChange={(event) =>
                          updateDraft((entry) => ({
                            ...entry,
                            format: event.target.value || undefined
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>MusicBrainz release ID</span>
                      <input
                        type="text"
                        value={editableEntry.musicbrainz_release_id ?? ''}
                        placeholder="e.g. f25d6e0a-…"
                        onChange={(event) =>
                          updateDraft((entry) => ({
                            ...entry,
                            musicbrainz_release_id: event.target.value || undefined
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Discogs release ID</span>
                      <input
                        type="number"
                        min={0}
                        value={editableEntry.discogs_release_id ?? ''}
                        onChange={(event) =>
                          updateDraft((entry) => ({
                            ...entry,
                            discogs_release_id: event.target.value
                              ? Number(event.target.value)
                              : undefined
                          }))
                        }
                      />
                    </label>
                    <label className="field library-editor__advanced-grid__wide">
                      <span>Styles (comma separated)</span>
                      <input
                        type="text"
                        value={stylesInput}
                        onChange={(event) => setStylesInput(event.target.value)}
                      />
                    </label>
                    <label className="field library-editor__advanced-grid__wide">
                      <span>Notes</span>
                      <textarea
                        rows={3}
                        value={editableEntry.notes ?? ''}
                        placeholder="Free-form notes about this release"
                        onChange={(event) =>
                          updateDraft((entry) => ({
                            ...entry,
                            notes: event.target.value || undefined
                          }))
                        }
                      />
                    </label>
                    <label className="field library-editor__advanced-grid__wide library-editor__advanced-grid__readonly">
                      <span>Folder on disk</span>
                      <input type="text" value={editableEntry.path} readOnly />
                    </label>
                  </div>
                </details>
              ) : null}

              {groupMode === 'artist' && selectedGroup.entries.length > 1 ? (
                <div className="library-group-picker">
                  <div>
                    <div className="section-title">Albums by {selectedGroup.title}</div>
                  </div>
                  <div className="library-group-picker__list">
                    {selectedGroup.entries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        className={`library-group-picker__item${selectedEntry.id === entry.id ? ' library-group-picker__item--active' : ''}`}
                        onClick={() => setSelectedEntryId(entry.id)}
                      >
                        {artworkSource(entry) ? (
                          <img
                            className="library-group-picker__art library-group-picker__art--image"
                            src={artworkSource(entry) ?? ''}
                            alt={`${entry.album} artwork`}
                          />
                        ) : (
                          <div className="library-group-picker__art" style={artworkStyle(entry.artworkSeed)}>
                            <span>{initialsFor(entry.album)}</span>
                          </div>
                        )}
                        <div className="library-group-picker__body">
                          <strong>{entry.album}</strong>
                          <span>{entry.year ?? 'Unknown year'} · {entry.tracks.length} tracks</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="library-track-editor">
                <div className="library-track-list">
                  {(editableEntry.tracks ?? selectedEntry.tracks).map((track, index) => {
                    const isThisTrack =
                      player.nowPlaying?.entry.id === selectedEntry.id &&
                      player.nowPlaying.trackIndex === index;
                    const formattedDuration = `${Math.floor(track.duration / 60)}:${String(
                      track.duration % 60
                    ).padStart(2, '0')}`;
                    return (
                      <div className={`library-track-row${isEditingDetails ? ' library-track-row--editing' : ''}`} key={`${selectedEntry.id}-${track.track_number}`}>
                        <strong>{String(track.track_number).padStart(2, '0')}</strong>
                        {isEditingDetails ? null : (
                          <button
                            className={`button button--ghost library-track-row__preview${
                              isThisTrack ? ' library-track-row__preview--active' : ''
                            }`}
                            type="button"
                            onClick={() => {
                              if (isThisTrack) {
                                player.togglePlayback();
                                return;
                              }
                              player.playEntry(selectedEntry, index);
                            }}
                          >
                            <FontAwesomeIcon icon={isThisTrack && player.isPlaying ? faPause : faPlay} />
                          </button>
                        )}
                        {isEditingDetails ? (
                          <div className="library-track-row__edit-fields">
                            <input
                              className="library-editor__inline-input library-track-row__title-input"
                              type="text"
                              value={track.title}
                              placeholder="Track title"
                              aria-label={`Title for track ${track.track_number}`}
                              onChange={(event) =>
                                updateDraft((entry) => ({
                                  ...entry,
                                  tracks: entry.tracks.map((entryTrack, trackIndex) =>
                                    trackIndex === index
                                      ? { ...entryTrack, title: event.target.value }
                                      : entryTrack
                                  )
                                }))
                              }
                            />
                            <input
                              className="library-editor__inline-input library-track-row__artist-input"
                              type="text"
                              value={track.artist ?? ''}
                              placeholder={editableEntry.artist === 'Various Artists' ? 'Track artist (required)' : `Track artist (defaults to ${editableEntry.artist})`}
                              aria-label={`Artist for track ${track.track_number}`}
                              onChange={(event) =>
                                updateDraft((entry) => ({
                                  ...entry,
                                  tracks: entry.tracks.map((entryTrack, trackIndex) =>
                                    trackIndex === index
                                      ? { ...entryTrack, artist: event.target.value || undefined }
                                      : entryTrack
                                  )
                                }))
                              }
                            />
                          </div>
                        ) : (
                          <span className="library-track-row__title">
                            {track.title}
                            {track.artist && track.artist !== selectedEntry.artist ? (
                              <small className="library-track-row__artist"> — {track.artist}</small>
                            ) : null}
                          </span>
                        )}
                        <small>{formattedDuration}</small>
                      </div>
                    );
                  })}
                </div>
              </div>

              {coverPickerOpen ? (
                <div
                  className="modal-backdrop"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Choose cover art source"
                  onClick={(event) => {
                    if (event.target === event.currentTarget) setCoverPickerOpen(false);
                  }}
                >
                  <div className="modal-card">
                    <div className="modal-card__header">
                      <h3>Update cover art</h3>
                      <p className="muted">Choose where to get the new cover from.</p>
                    </div>
                    <div className="modal-card__actions">
                      <button
                        type="button"
                        className="button button--primary"
                        disabled={!bridgeAvailable}
                        onClick={async () => {
                          setCoverPickerOpen(false);
                          await onPickArtwork(selectedEntry.id);
                        }}
                      >
                        Pick a file…
                      </button>
                      <button
                        type="button"
                        className="button"
                        disabled={!bridgeAvailable}
                        onClick={async () => {
                          setCoverPickerOpen(false);
                          await onFetchArtworkOnline(selectedEntry.id);
                        }}
                        title="Search MusicBrainz / Discogs for cover art"
                      >
                        Fetch from databases
                      </button>
                      <button
                        type="button"
                        className="button button--ghost"
                        onClick={() => setCoverPickerOpen(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <div className="inspector-empty">
              <strong>No selection</strong>
            </div>
          )}
        </section>
      </section>
    </div>
  );
}