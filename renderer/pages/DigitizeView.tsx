import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCompactDisc, faRecordVinyl } from '@fortawesome/free-solid-svg-icons';
import type { DiscInfo, MatchCandidate, RipOptions, RipProgressEvent } from '../../core/utils/contracts';
import { CdPane } from './CdPane';
import { VinylTapePane } from './VinylTapePane';
import { DiscogsSidebar } from '../components/DiscogsSidebar';

type DigitizeMode = 'cd' | 'vinyl';

interface DigitizeViewProps {
  disc: DiscInfo | null;
  stage: string;
  isBusy: boolean;
  progress: RipProgressEvent | null;
  matches: MatchCandidate[];
  selectedMatchId: string | null;
  selectedCandidate: MatchCandidate | null;
  options: RipOptions;
  bridgeAvailable: boolean;
  onDetect: () => void;
  onSelect: (id: string) => void;
  onOptionsChange: (options: RipOptions) => void;
  onStartRip: () => void;
  onSelectManualCandidate: (candidate: MatchCandidate) => void;
  onRipUnknown: () => void;
  onNavigateToSettings: () => void;
}

export function DigitizeView({
  disc,
  stage,
  isBusy,
  progress,
  matches,
  selectedMatchId,
  selectedCandidate,
  options,
  bridgeAvailable,
  onDetect,
  onSelect,
  onOptionsChange,
  onStartRip,
  onSelectManualCandidate,
  onRipUnknown,
  onNavigateToSettings
}: DigitizeViewProps) {
  const [mode, setMode] = useState<DigitizeMode>('cd');

  return (
    <div className="digitize-view">
      <div className="digitize-toggle" role="group" aria-label="Digitize mode">
        <button
          type="button"
          className={`digitize-toggle__btn${mode === 'cd' ? ' digitize-toggle__btn--active' : ''}`}
          onClick={() => setMode('cd')}
        >
          <FontAwesomeIcon icon={faCompactDisc} />
          CD
        </button>
        <button
          type="button"
          className={`digitize-toggle__btn${mode === 'vinyl' ? ' digitize-toggle__btn--active' : ''}`}
          onClick={() => setMode('vinyl')}
        >
          <FontAwesomeIcon icon={faRecordVinyl} />
          Vinyl &amp; Tape
        </button>
      </div>

      <div className="digitize-layout">
        <div className="digitize-pipeline">
          {mode === 'cd' ? (
            <CdPane
              disc={disc}
              stage={stage}
              isBusy={isBusy}
              progress={progress}
              matches={matches}
              selectedMatchId={selectedMatchId}
              options={options}
              onDetect={onDetect}
              onSelect={onSelect}
              onOptionsChange={onOptionsChange}
              onStartRip={onStartRip}
              onRipUnknown={onRipUnknown}
            />
          ) : (
            <VinylTapePane />
          )}
        </div>

        <aside className="digitize-sidebar">
          <DiscogsSidebar
            mode={mode}
            selectedCandidate={selectedCandidate}
            options={options}
            onOptionsChange={onOptionsChange}
            bridgeAvailable={bridgeAvailable}
            onSelectManualCandidate={onSelectManualCandidate}
            onNavigateToSettings={onNavigateToSettings}
          />
        </aside>
      </div>
    </div>
  );
}
