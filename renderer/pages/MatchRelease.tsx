import { useDeferredValue, useEffect, useRef } from 'react';
import type { MatchCandidate, RipOptions } from '../../core/utils/contracts';

function formatDuration(seconds: number): string {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function scoreModifier(score: number): string {
  if (score >= 85) return ' match-card__score--high';
  if (score < 60) return ' match-card__score--low';
  return '';
}

interface MatchReleaseProps {
  matches: MatchCandidate[];
  selectedMatchId: string | null;
  options: RipOptions;
  isBusy: boolean;
  onSelect: (matchId: string) => void;
  onOptionsChange: (options: RipOptions) => void;
  onStartRip: () => void;
}

export function MatchRelease({
  matches,
  selectedMatchId,
  options,
  isBusy,
  onSelect,
  onOptionsChange,
  onStartRip
}: MatchReleaseProps) {
  const deferredMatches = useDeferredValue(matches);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = deferredMatches.findIndex((match) => match.matchId === selectedMatchId);

  useEffect(() => {
    if (selectedIndex < 0) {
      return;
    }

    cardRefs.current[selectedIndex]?.focus();
  }, [selectedIndex]);

  const moveSelection = (nextIndex: number) => {
    const boundedIndex = Math.max(0, Math.min(nextIndex, deferredMatches.length - 1));
    const nextMatch = deferredMatches[boundedIndex];
    if (!nextMatch) {
      return;
    }

    onSelect(nextMatch.matchId);
  };

  const handleMatchKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        event.preventDefault();
        moveSelection(currentIndex + 1);
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        event.preventDefault();
        moveSelection(currentIndex - 1);
        break;
      case 'Home':
        event.preventDefault();
        moveSelection(0);
        break;
      case 'End':
        event.preventDefault();
        moveSelection(deferredMatches.length - 1);
        break;
      default:
        break;
    }
  };

  return (
    <section className="panel-stack">
      <section className="panel">
        <div className="panel__header">
          <div>
            <div className="eyebrow">Step 2</div>
            <h2>Choose the catalog match for this disc</h2>
          </div>
          <p>Pick the entry that best matches the CD in the drive before you start ripping files.</p>
        </div>

        <p className="panel__hint">Use the arrow keys to move between matches, then press Tab to continue to rip options.</p>

        <div className="match-list">
          {deferredMatches.map((match, index) => {
            const active = match.matchId === selectedMatchId;
            const sourceLabel =
              match.source === 'musicbrainz' ? 'MusicBrainz'
              : match.source === 'freedb' ? 'FreeDB'
              : 'Discogs';
            return (
              <button
                key={match.matchId}
                type="button"
                className={`match-card${active ? ' match-card--active' : ''}`}
                ref={(element) => {
                  cardRefs.current[index] = element;
                }}
                tabIndex={active || (selectedIndex < 0 && index === 0) ? 0 : -1}
                aria-pressed={active}
                onClick={() => onSelect(match.matchId)}
                onKeyDown={(event) => handleMatchKeyDown(event, index)}
              >
                <div className="match-card__top">
                  <div className={`match-card__score${scoreModifier(match.score)}`}>{match.score}</div>
                  {match.coverArtUrl ? (
                    <img
                      className="match-card__cover"
                      src={match.coverArtUrl}
                      alt=""
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                  ) : null}
                  <div className="match-card__body">
                    <div className="match-card__title-row">
                      <strong>{match.title}</strong>
                      <span className={`match-card__source match-card__source--${match.source}`}>{sourceLabel}</span>
                    </div>
                    <span>{match.artist}</span>
                    <small>
                      {[
                        match.year ?? 'Unknown year',
                        match.label ?? 'Independent',
                        match.country,
                        match.format,
                        `${match.tracks.length} tracks`
                      ].filter(Boolean).join(' · ')}
                    </small>
                    {match.styles && match.styles.length > 0 ? (
                      <div className="tag-row tag-row--small">
                        {match.styles.slice(0, 4).map((s) => (
                          <span className="tag-chip tag-chip--small" key={s}>{s}</span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                {active && match.tracks.length > 0 ? (
                  <ol className="match-track-list">
                    {match.tracks.map((track) => {
                      const dur = formatDuration(track.duration);
                      return (
                        <li key={track.trackNumber} className="match-track-row">
                          <span className="match-track-row__num">{String(track.trackNumber).padStart(2, '0')}</span>
                          <span className="match-track-row__title">{track.title || `Track ${track.trackNumber}`}</span>
                          {dur ? <span className="match-track-row__dur">{dur}</span> : <span />}
                        </li>
                      );
                    })}
                  </ol>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel panel--split">
        <div>
          <div className="eyebrow">Step 3</div>
          <h2>Check the selected match and start the rip</h2>
          <p>
            Your default output and metadata settings are shown above. Here you only need to confirm that this
            is the right catalog entry for the disc in the drive.
          </p>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={options.addToDiscogsCollection}
              onChange={(event) =>
                onOptionsChange({ ...options, addToDiscogsCollection: event.target.checked })
              }
            />
            <span>Mark this match for later Discogs collection sync</span>
          </label>
        </div>

        <div className="confirm-panel">
          {(() => {
            const selected = matches.find((m) => m.matchId === selectedMatchId);
            const root = options.libraryRoot?.trim();
            const destination = selected && root
              ? `${root.replace(/[\\/]+$/, '')}/${selected.artist}/${selected.year ?? '0000'} - ${selected.title}`
              : null;
            return (
              <>
                {root ? (
                  <p className="confirm-panel__destination">
                    <span className="eyebrow">Saving to library folder</span>
                    <code title={destination ?? root}>{destination ?? root}</code>
                  </p>
                ) : (
                  <p className="confirm-panel__destination confirm-panel__destination--warn">
                    No library folder configured. Set one in the Library tab or Settings before ripping.
                  </p>
                )}
                <button
                  className="button button--primary"
                  onClick={onStartRip}
                  disabled={isBusy || !selectedMatchId || !root}
                >
                  {isBusy ? 'Ripping disc…' : 'Rip This Disc'}
                </button>
              </>
            );
          })()}
        </div>
      </section>
    </section>
  );
}