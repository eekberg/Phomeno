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
  saveState: {
    entryId: string | null;
    status: 'idle' | 'saving' | 'saved' | 'error';
    message: string | null;
  };
  onUpdateEntry: (entryId: string, updater: (entry: LibraryEntry) => LibraryEntry) => void;
  onImportFolder: () => void | Promise<void>;
  onPickArtwork: (entryId: string) => void | Promise<void>;
  onRefreshFromDiscogs: (entryId: string) => void | Promise<void>;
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

export function LibraryView({ entries, bridgeAvailable, saveState, onUpdateEntry, onImportFolder, onPickArtwork, onRefreshFromDiscogs, player }: LibraryViewProps) {
  const [groupMode, setGroupMode] = useState<LibraryGroupMode>('album');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(entries[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [isEditingDetails, setIsEditingDetails] = useState(false);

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
  }, [selectedEntryId, selectedGroupId]);

  const selectedEntry = selectedGroup?.entries.find((entry) => entry.id === selectedEntryId)
    ?? selectedGroup?.entries[0]
    ?? null;
  const selectedSaveState = selectedEntry && saveState.entryId === selectedEntry.id ? saveState : null;

  return (
    <div className="view-stack">
      <section className="library-layout">
        <section className="panel library-grid-panel">
          <div className="panel__header panel__header--stacked">
            <div className="panel__header-row">
              <div>
                <div className="eyebrow">Groups</div>
                <h2>{groupMode === 'album' ? 'Albums in the library' : 'Artists in the library'}</h2>
              </div>
              <button className="button button--primary" type="button" disabled={!bridgeAvailable} onClick={() => onImportFolder()}>
                Import Folder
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
              <div className="library-editor__hero">
                {artworkSource(selectedEntry) ? (
                  <img
                    className="library-editor__art library-editor__art--image"
                    src={artworkSource(selectedEntry) ?? ''}
                    alt={`${selectedEntry.album} cover`}
                  />
                ) : (
                  <div className="library-editor__art" style={artworkStyle(selectedEntry.artworkSeed)}>
                    <span>{initialsFor(selectedEntry.album)}</span>
                  </div>
                )}

                <div className="library-editor__meta">
                  <div className="eyebrow">Release</div>
                  <h2>{selectedEntry.album}</h2>
                  <div className="library-editor__summary">
                    <div className="library-editor__headline">{selectedEntry.artist}</div>
                    <div className="library-editor__facts">
                      <span>{selectedEntry.year ?? 'Unknown year'}</span>
                      {selectedEntry.label ? <span>{selectedEntry.label}</span> : null}
                      {(selectedEntry.genre ?? []).map((genre) => (
                        <span key={genre}>{genre}</span>
                      ))}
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
                      onClick={() => setIsEditingDetails((current) => !current)}
                    >
                      {isEditingDetails ? 'Hide Details' : 'Edit Details'}
                    </button>
                    <button
                      className="button"
                      type="button"
                      disabled={!bridgeAvailable}
                      onClick={() => onPickArtwork(selectedEntry.id)}
                    >
                      {selectedEntry.artworkPath ? 'Change Cover Art' : 'Add Cover Art'}
                    </button>
                    <button
                      className="button"
                      type="button"
                      disabled={!bridgeAvailable || !selectedEntry.discogs_release_id}
                      onClick={() => onRefreshFromDiscogs(selectedEntry.id)}
                    >
                      Refresh From Discogs
                    </button>
                  </div>
                </div>
              </div>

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

              {isEditingDetails ? (
                <div className="library-editor__fields" aria-label="Edit release details">
                  <label className="field">
                    <span>Artist</span>
                    <input
                      type="text"
                      value={selectedEntry.artist}
                      onChange={(event) =>
                        onUpdateEntry(selectedEntry.id, (entry) => ({ ...entry, artist: event.target.value }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Album</span>
                    <input
                      type="text"
                      value={selectedEntry.album}
                      onChange={(event) =>
                        onUpdateEntry(selectedEntry.id, (entry) => ({ ...entry, album: event.target.value }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Year</span>
                    <input
                      type="number"
                      value={selectedEntry.year ?? ''}
                      onChange={(event) =>
                        onUpdateEntry(selectedEntry.id, (entry) => ({
                          ...entry,
                          year: event.target.value ? Number(event.target.value) : undefined
                        }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Label</span>
                    <input
                      type="text"
                      value={selectedEntry.label ?? ''}
                      onChange={(event) =>
                        onUpdateEntry(selectedEntry.id, (entry) => ({ ...entry, label: event.target.value || undefined }))
                      }
                    />
                  </label>
                  <label className="field library-editor__genres">
                    <span>Genres</span>
                    <input
                      type="text"
                      value={(selectedEntry.genre ?? []).join(', ')}
                      onChange={(event) =>
                        onUpdateEntry(selectedEntry.id, (entry) => ({
                          ...entry,
                          genre: event.target.value
                            .split(',')
                            .map((value) => value.trim())
                            .filter(Boolean)
                        }))
                      }
                    />
                  </label>
                </div>
              ) : null}

              <div className="library-track-editor">
                <div className="library-track-list">
                  {selectedEntry.tracks.map((track, index) => (
                    <div className="library-track-row" key={`${selectedEntry.id}-${track.track_number}`}>
                      <strong>{String(track.track_number).padStart(2, '0')}</strong>
                      <button
                        className={`button button--ghost library-track-row__preview${
                          player.nowPlaying?.entry.id === selectedEntry.id && player.nowPlaying.trackIndex === index
                            ? ' library-track-row__preview--active'
                            : ''
                        }`}
                        type="button"
                        onClick={() => {
                          const isThisTrack =
                            player.nowPlaying?.entry.id === selectedEntry.id &&
                            player.nowPlaying.trackIndex === index;
                          if (isThisTrack) {
                            player.togglePlayback();
                            return;
                          }
                          player.playEntry(selectedEntry, index);
                        }}
                      >
                        <FontAwesomeIcon
                          icon={
                            player.nowPlaying?.entry.id === selectedEntry.id &&
                            player.nowPlaying.trackIndex === index &&
                            player.isPlaying
                              ? faPause
                              : faPlay
                          }
                        />
                      </button>
                      <input
                        type="text"
                        value={track.title}
                        onChange={(event) =>
                          onUpdateEntry(selectedEntry.id, (entry) => ({
                            ...entry,
                            tracks: entry.tracks.map((entryTrack, trackIndex) =>
                              trackIndex === index ? { ...entryTrack, title: event.target.value } : entryTrack
                            )
                          }))
                        }
                      />
                      <small>{Math.floor(track.duration / 60)}:{String(track.duration % 60).padStart(2, '0')}</small>
                    </div>
                  ))}
                </div>
              </div>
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