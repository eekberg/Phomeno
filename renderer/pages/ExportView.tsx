import type { Session } from '../../core/session/schema';
import type { ExportFormat, ExportResult } from '../../core/utils/contracts';

interface ExportViewProps {
  session: Session | null;
  lastExport: ExportResult | null;
  isBusy: boolean;
  onExport: (format: ExportFormat) => void;
  onResetSession: () => void;
}

export function ExportView({ session, lastExport, isBusy, onExport, onResetSession }: ExportViewProps) {
  return (
    <section className="panel-stack">
      <section className="panel panel--split">
        <div>
          <div className="eyebrow">Export batch</div>
          <h2>Save the batch log in the format you need</h2>
          <p>
            Export the batch summary after ripping. JSON keeps the full structure, while CSV and SQL give you
            flatter handoff formats.
          </p>
        </div>
        <div className="button-row">
          <button className="button" onClick={() => onExport('json')} disabled={isBusy}>
            Export JSON
          </button>
          <button className="button" onClick={() => onExport('csv')} disabled={isBusy}>
            Export CSV
          </button>
          <button className="button" onClick={() => onExport('sql')} disabled={isBusy}>
            Export SQL
          </button>
        </div>
      </section>

      <section className="panel panel--split">
        <div>
          <div className="section-title">Batch contents</div>
          <strong>{session?.releases.length ?? 0} releases added in this batch</strong>
          <p>
            {session?.releases.reduce((count, release) => count + release.tracks.length, 0) ?? 0} tracks are
            currently listed in the batch log.
          </p>
        </div>
        <div className="confirm-panel">
          <p>{lastExport ? `Last export written to: ${lastExport.filePath}` : 'No batch export has been written yet.'}</p>
          <button className="button button--ghost" onClick={onResetSession} disabled={isBusy}>
            Start New Batch
          </button>
        </div>
      </section>
    </section>
  );
}