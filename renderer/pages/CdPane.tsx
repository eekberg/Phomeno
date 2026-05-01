import type { DiscInfo, MatchCandidate, RipOptions, RipProgressEvent } from '../../core/utils/contracts';
import { InsertDisc } from './InsertDisc';
import { MatchRelease } from './MatchRelease';

interface CdPaneProps {
  disc: DiscInfo | null;
  stage: string;
  isBusy: boolean;
  progress: RipProgressEvent | null;
  matches: MatchCandidate[];
  selectedMatchId: string | null;
  options: RipOptions;
  onDetect: () => void;
  onSelect: (id: string) => void;
  onOptionsChange: (options: RipOptions) => void;
  onStartRip: () => void;
}

export function CdPane({
  disc,
  stage,
  isBusy,
  progress,
  matches,
  selectedMatchId,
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
          {options.discogsToken ? (
            <>
              No automatic matches found for this disc. The disc is readable, but it's not in the MusicBrainz database.
              Use the <strong>Discogs search panel on the right</strong> to manually find your release by artist, album, or barcode.
            </>
          ) : (
            <>
              No catalog matches were found for this disc. Check that the disc is readable, or add a Discogs token
              in Settings to broaden the search.
            </>
          )}
        </div>
      ) : null}

      {matches.length > 0 ? (
        <MatchRelease
          matches={matches}
          selectedMatchId={selectedMatchId}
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
