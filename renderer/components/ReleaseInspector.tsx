import type { MatchCandidate } from '../../core/utils/contracts';

interface ReleaseInspectorProps {
  candidate: MatchCandidate | null;
  bridgeAvailable: boolean;
}

export function ReleaseInspector({ candidate, bridgeAvailable }: ReleaseInspectorProps) {
  return (
    <section className="panel panel--inspector">
      <div className="panel__header">
        <div>
          <div className="eyebrow">Disc match details</div>
          <h2>Review the currently selected catalog entry</h2>
        </div>
        <p>{bridgeAvailable ? 'Looking at live match data for the current disc.' : 'Showing sample match data in preview mode.'}</p>
      </div>

      {candidate ? (
        <div className="inspector-layout">
          <div className="inspector-summary">
            <div className="section-title">Matched entry</div>
            <strong>{candidate.title}</strong>
            <span>{candidate.artist}</span>
            <small>
              Discogs #{candidate.discogsReleaseId} · {candidate.year ?? 'Unknown year'}
            </small>
            <div className="tag-row">
              {(candidate.genre ?? ['Unclassified']).map((genre) => (
                <span className="tag-chip" key={genre}>
                  {genre}
                </span>
              ))}
            </div>
          </div>

          <div className="inspector-tracks">
            <div className="section-title">Tracks from the selected match</div>
            {candidate.tracks.map((track) => (
              <div className="inspector-track" key={track.trackNumber}>
                <strong>{String(track.trackNumber).padStart(2, '0')}</strong>
                <span>{track.title}</span>
                <small>{Math.floor(track.duration / 60)}:{String(track.duration % 60).padStart(2, '0')}</small>
              </div>
            ))}
          </div>

          <div className="inspector-actions">
            <div className="section-title">What to verify</div>
            <p>
              Check the artist, album title, year, and track list before moving into the rip step. Later this
              panel can also show label, format, artwork, and Discogs collection status.
            </p>
          </div>
        </div>
      ) : (
        <div className="inspector-empty">
          <strong>No disc match selected yet</strong>
          <p>
            Read a disc first, then pick the best catalog match. In preview mode, sample disc data is used so
            the workflow still stays usable.
          </p>
        </div>
      )}
    </section>
  );
}