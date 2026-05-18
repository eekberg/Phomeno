import { useState, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass, faCircleNotch, faArrowUpRightFromSquare, faGear, faXmark } from '@fortawesome/free-solid-svg-icons';
import type { MatchCandidate, RipOptions } from '../../core/utils/contracts';

type DigitizeMode = 'cd' | 'vinyl';

interface DiscogsSidebarProps {
  mode: DigitizeMode;
  selectedCandidate: MatchCandidate | null;
  options: RipOptions;
  onOptionsChange: (options: RipOptions) => void;
  bridgeAvailable: boolean;
  onSelectManualCandidate?: (candidate: MatchCandidate) => void;
  onNavigateToSettings: () => void;
}

function formatDuration(seconds: number): string {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function ReleaseCard({
  candidate,
  options,
  onOptionsChange
}: {
  candidate: MatchCandidate;
  options: RipOptions;
  onOptionsChange: (options: RipOptions) => void;
}) {
  const hasToken = Boolean(options.discogsToken);
  const discogsUrl = candidate.discogsReleaseId
    ? `https://www.discogs.com/release/${candidate.discogsReleaseId}`
    : null;

  return (
    <div className="discogs-release">
      {candidate.coverArtUrl ? (
        <img
          className="discogs-release__cover"
          src={candidate.coverArtUrl}
          alt=""
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
      ) : null}
      <div className="discogs-release__header">
        <div className="discogs-release__artist">{candidate.artist}</div>
        <div className="discogs-release__album">{candidate.title}</div>
        <div className="discogs-release__meta">
          {[
            candidate.year,
            candidate.label,
            candidate.catalogNumber,
            candidate.country,
            candidate.format,
            candidate.tracks.length > 0 ? `${candidate.tracks.length} tracks` : null
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        {candidate.genre && candidate.genre.length > 0 ? (
          <div className="tag-row">
            {candidate.genre.map((g) => (
              <span className="tag-chip" key={g}>{g}</span>
            ))}
          </div>
        ) : null}
        {candidate.styles && candidate.styles.length > 0 ? (
          <div className="tag-row">
            {candidate.styles.map((s) => (
              <span className="tag-chip tag-chip--style" key={s}>{s}</span>
            ))}
          </div>
        ) : null}
        {candidate.notes ? (
          <p className="discogs-release__notes">{candidate.notes}</p>
        ) : null}
      </div>

      {candidate.tracks.length > 0 ? (
        <ol className="discogs-tracklist">
          {candidate.tracks.map((track) => {
            const dur = formatDuration(track.duration);
            return (
              <li key={track.trackNumber} className="discogs-track">
                <span className="discogs-track__num">{String(track.trackNumber).padStart(2, '0')}</span>
                <span className="discogs-track__title">{track.title}</span>
                {dur ? <span className="discogs-track__dur">{dur}</span> : <span />}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="discogs-release__no-tracks">Track list not available — fetch from Discogs to populate.</p>
      )}

      <div className="discogs-release__footer">
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={options.addToDiscogsCollection}
            disabled={!hasToken}
            onChange={(e) => onOptionsChange({ ...options, addToDiscogsCollection: e.target.checked })}
          />
          <span>{hasToken ? 'Add to Discogs collection after rip' : 'Add to collection (needs token in Settings)'}</span>
        </label>
        {discogsUrl ? (
          <a
            className="discogs-release__link"
            href={discogsUrl}
            target="_blank"
            rel="noreferrer"
          >
            View on Discogs <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function DiscogsSidebar({
  mode,
  selectedCandidate,
  options,
  onOptionsChange,
  bridgeAvailable,
  onSelectManualCandidate,
  onNavigateToSettings
}: DiscogsSidebarProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<MatchCandidate[]>([]);
  const [manualCandidate, setManualCandidate] = useState<MatchCandidate | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const hasToken = Boolean(options.discogsToken);

  // In CD mode the pipeline-detected match is the fallback; manual overrides it.
  // In Vinyl mode there is no pipeline match, only manual.
  const activeCandidate = manualCandidate ?? (mode === 'cd' ? selectedCandidate : null);

  // Pre-fill the search box from the CD match so the user can refine easily
  useEffect(() => {
    if (mode === 'cd' && selectedCandidate && !manualCandidate && !query) {
      setQuery(`${selectedCandidate.artist} ${selectedCandidate.title}`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCandidate, mode]);

  const runSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    setResults([]);
    setManualCandidate(null);
    try {
      const found = bridgeAvailable
        ? await window.phomeno.searchDiscogs(query, options)
        : [];
      setResults(found);
      if (found.length === 0) setSearchError('No results found. Try a different query.');
    } catch {
      setSearchError('Search failed. Check your Discogs token in Settings.');
    } finally {
      setSearching(false);
    }
  };

  const selectManualCandidate = async (candidate: MatchCandidate) => {
    setManualCandidate(candidate);
    setResults([]);

    let enriched = candidate;

    // Fetch full tracklist if not already present
    if (bridgeAvailable && options.discogsToken && candidate.discogsReleaseId > 0 && candidate.tracks.length === 0) {
      try {
        const release = await window.phomeno.fetchDiscogsRelease(candidate.discogsReleaseId, options.discogsToken);
        if (release) {
          enriched = {
            ...candidate,
            tracks: release.tracks.map((t) => ({
              trackNumber: t.track_number,
              title: t.title,
              duration: t.duration
            }))
          };
          setManualCandidate(enriched);
        }
      } catch (fetchError) {
        console.error('Failed to fetch Discogs tracklist:', fetchError);
      }
    }

    onSelectManualCandidate?.(enriched);
  };

  const clearSelection = () => {
    setManualCandidate(null);
    setResults([]);
    setSearchError(null);
  };

  return (
    <section className="panel discogs-sidebar">
      <div className="eyebrow">Discogs</div>

      {/* ── No token CTA ─────────────────────────────── */}
      {!hasToken && (
        <div className="discogs-no-token">
          <p>Connect your Discogs account to search the catalog and add releases to your collection.</p>
          <button
            type="button"
            className="button button--primary discogs-no-token__btn"
            onClick={onNavigateToSettings}
          >
            <FontAwesomeIcon icon={faGear} />
            Set up Discogs token
          </button>
        </div>
      )}

      {/* ── Search form (both modes) ──────────────────── */}
      {hasToken && (
        <div className="discogs-search">
          <div className="discogs-search__row">
            <input
              type="text"
              className="discogs-search__input"
              placeholder={mode === 'cd' ? 'Refine or override CD match…' : 'Search artist or release…'}
              value={query}
              disabled={searching}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void runSearch(); }}
            />
            <button
              className="button button--primary discogs-search__btn"
              type="button"
              disabled={searching || !query.trim()}
              onClick={() => void runSearch()}
            >
              {searching
                ? <FontAwesomeIcon icon={faCircleNotch} spin />
                : <FontAwesomeIcon icon={faMagnifyingGlass} />}
            </button>
          </div>

          {searchError && <p className="discogs-hint discogs-hint--error">{searchError}</p>}

          {/* Results list */}
          {results.length > 0 && (
            <div className="discogs-results">
              {results.map((r) => (
                <button
                  key={r.discogsReleaseId}
                  type="button"
                  className="discogs-result-card"
                  onClick={() => void selectManualCandidate(r)}
                >
                  <strong>{r.artist}</strong>
                  <span>{r.title}</span>
                  <small>{[r.year, r.label].filter(Boolean).join(' · ')}</small>
                </button>
              ))}
            </div>
          )}

          {/* Clear manual override */}
          {manualCandidate && (
            <button
              className="button button--ghost discogs-search__clear"
              type="button"
              onClick={clearSelection}
            >
              <FontAwesomeIcon icon={faXmark} />
              Clear override
            </button>
          )}
        </div>
      )}

      {/* ── Release card ─────────────────────────────── */}
      {activeCandidate ? (
        <ReleaseCard
          candidate={activeCandidate}
          options={options}
          onOptionsChange={onOptionsChange}
        />
      ) : (
        hasToken && (
          <div className="discogs-empty">
            <strong>{mode === 'cd' ? 'No match yet' : 'No release selected'}</strong>
            <p>
              {mode === 'cd'
                ? 'Read a disc — or search above to manually pick a Discogs release.'
                : 'Search above to find the release and auto-fill track metadata.'}
            </p>
          </div>
        )
      )}
    </section>
  );
}
