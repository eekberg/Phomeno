import type { DiscInfo, RipProgressEvent } from '../../core/utils/contracts';
import { ProgressMeter } from '../components/ProgressMeter';

interface InsertDiscProps {
  disc: DiscInfo | null;
  isBusy: boolean;
  progress: RipProgressEvent | null;
  onDetect: () => void;
}

export function InsertDisc({ disc, isBusy, progress, onDetect }: InsertDiscProps) {
  return (
    <section className="panel panel--hero">
      <div className="panel__copy">
        <div className="eyebrow">Step 1</div>
        <h2>Read the disc that is currently in the drive</h2>
        <p>
          Start here each time you load a CD. The app reads the table of contents and uses it to look for
          the closest catalog match.
        </p>
        <button className="button button--primary" onClick={onDetect} disabled={isBusy}>
          {isBusy ? 'Reading disc…' : 'Read Disc'}
        </button>
        {progress && progress.phase !== 'complete' ? (
          <ProgressMeter value={progress.progress} label={progress.message} />
        ) : null}
      </div>

      <div className="disc-card">
        <div className="section-title">Drive</div>
        {disc ? (
          <>
            <strong>{disc.driveName}</strong>
            <span>{disc.trackCount} tracks found on the disc</span>
            <small>Disc ID: {disc.discId}</small>
          </>
        ) : (
          <>
            <strong>No disc has been read yet</strong>
            <span>Insert a CD, then run the read step.</span>
          </>
        )}
      </div>
    </section>
  );
}