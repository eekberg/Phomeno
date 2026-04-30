import type { DiscInfo, MatchCandidate, RipOptions, RipProgressEvent } from '../../core/utils/contracts';
import { InsertDisc } from './InsertDisc';
import { MatchRelease } from './MatchRelease';

interface CdPaneProps {
  disc: DiscInfo | null;
  stage: string;
  isBusy: boolean;
  progress: RipProgressEvent | null;
  matches: MatchCandidate[];
  selectedReleaseId: number | null;
  options: RipOptions;
  onDetect: () => void;
  onSelect: (id: number) => void;
  onOptionsChange: (options: RipOptions) => void;
  onStartRip: () => void;
}

export function CdPane({
  disc,
  stage,
  isBusy,
  progress,
  matches,
  selectedReleaseId,
  options,
  onDetect,
  onSelect,
  onOptionsChange,
  onStartRip
}: CdPaneProps) {
  return (
    <div className="pane-stack">
      <InsertDisc
        disc={disc}
        isBusy={isBusy && stage === 'insert'}
        progress={progress}
        onDetect={onDetect}
      />

      {stage === 'match' && !isBusy && matches.length === 0 ? (
        <div className="info-banner">
          No catalog matches were found for this disc. Check that the disc is readable, or add a Discogs token
          in Settings to broaden the search.
        </div>
      ) : null}

      {matches.length > 0 ? (
        <MatchRelease
          matches={matches}
          selectedReleaseId={selectedReleaseId}
          options={options}
          isBusy={isBusy}
          onSelect={onSelect}
          onOptionsChange={onOptionsChange}
          onStartRip={onStartRip}
        />
      ) : null}
    </div>
  );
}
