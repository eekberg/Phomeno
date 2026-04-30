import type { MatchCandidate, RipProgressEvent } from '../../core/utils/contracts';
import { ProgressMeter } from '../components/ProgressMeter';

interface RipProgressProps {
  candidate: MatchCandidate | null;
  progress: RipProgressEvent | null;
}

export function RipProgress({ candidate, progress }: RipProgressProps) {
  return (
    <section className="panel panel--progress">
      <div>
        <div className="eyebrow">Step 4</div>
        <h2>Follow the rip as it runs</h2>
        <p>{progress?.message ?? 'Once you start the rip, progress for this disc will show here.'}</p>
      </div>

      <ProgressMeter value={progress?.progress ?? 0} label={progress?.phase ?? 'waiting'} />

      {candidate ? (
        <div className="track-strip">
          {candidate.tracks.map((track) => (
            <div className="track-strip__item" key={track.trackNumber}>
              <strong>{String(track.trackNumber).padStart(2, '0')}</strong>
              <span>{track.title}</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}