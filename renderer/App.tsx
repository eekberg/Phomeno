import { useEffect, useState } from 'react';
import { Shell } from './components/Shell';
import { ReleaseInspector } from './components/ReleaseInspector';
import { SessionPanel, type AppView } from './components/SessionPanel';
import { PlayerBar } from './components/PlayerBar';
import { DigitizeView } from './pages/DigitizeView';
import { ExportView } from './pages/ExportView';
import { LibraryView } from './pages/LibraryView';
import { SettingsView } from './pages/SettingsView';
import { useAppModel } from './state/useAppModel';
import { usePlayerState } from './state/usePlayerState';

export default function App() {
  const model = useAppModel();
  const player = usePlayerState();
  const [activeView, setActiveView] = useState<AppView>('library');

  useEffect(() => {
    if (model.stage === 'export') {
      setActiveView('export');
      return;
    }

    if (model.stage === 'match' || model.stage === 'rip') {
      setActiveView('ingest');
    }
  }, [model.stage]);

  return (
    <>
    <Shell
      navigation={
        <SessionPanel
          activeView={activeView}
          onSelectView={setActiveView}
        />
      }
    >
      {!model.bridgeAvailable ? (
        <div className="info-banner">
          Preview mode is active because there is no connected disc drive in this session. You can still walk
          through the rip flow with sample disc data.
        </div>
      ) : null}

      {model.error ? <div className="error-banner">{model.error}</div> : null}

      {activeView === 'settings' ? (
        <SettingsView options={model.options} onOptionsChange={model.setOptions} />
      ) : null}

      {activeView === 'overview' ? (
        <div className="view-stack">
          <section className="panel panel--overview-intro">
            <div>
              <div className="eyebrow">Overview</div>
              <h2>See what this batch contains right now</h2>
              <p>
                This page answers three questions: which step you are on, whether the current disc has likely
                matches, and whether anything has already been exported.
              </p>
            </div>
            <div className="overview-metrics">
              <div>
                <span>Current step</span>
                <strong>{model.stage}</strong>
              </div>
              <div>
                <span>Possible matches</span>
                <strong>{model.matches.length}</strong>
              </div>
              <div>
                <span>Last export</span>
                <strong>{model.lastExport ? model.lastExport.format.toUpperCase() : 'None'}</strong>
              </div>
              <div>
                <span>Releases added</span>
                <strong>{model.summary?.releaseCount ?? 0}</strong>
              </div>
              <div>
                <span>Tracks saved</span>
                <strong>{model.session?.releases.reduce((count, release) => count + release.tracks.length, 0) ?? 0}</strong>
              </div>
            </div>
          </section>

          <section className="panel panel--split">
            <div>
              <div className="section-title">Last added release</div>
              {model.session?.releases.at(-1) ? (
                <div className="latest-release-card latest-release-card--main">
                  <strong>{model.session.releases.at(-1)?.artist}</strong>
                  <span>{model.session.releases.at(-1)?.album}</span>
                  <small>{model.session.releases.at(-1)?.tracks.length} tracks</small>
                </div>
              ) : (
                <div className="latest-release-card latest-release-card--empty">No release has been added yet.</div>
              )}
            </div>
            <div className="confirm-panel">
              <p>
                Use this page for batch context only. The actual disc work stays in the Rip Disc tab so the
                main task is not competing with summary panels.
              </p>
            </div>
          </section>

          <ReleaseInspector candidate={model.selectedCandidate} bridgeAvailable={model.bridgeAvailable} />
        </div>
      ) : null}

      {activeView === 'library' ? (
        <LibraryView
          entries={model.libraryEntries}
          bridgeAvailable={model.bridgeAvailable}
          libraryRoot={model.options.libraryRoot}
          saveState={model.librarySaveState}
          onUpdateEntry={model.updateLibraryEntry}
          onImportFolder={model.importLibraryFolder}
          onPickArtwork={model.pickLibraryArtwork}
          onRefreshFromDiscogs={model.refreshLibraryEntryFromDiscogs}
          onFetchArtworkOnline={model.fetchLibraryArtworkOnline}
          onClearSaveState={model.clearLibrarySaveState}
          onChangeLibraryRoot={model.changeLibraryRoot}
          onRevealLibraryRoot={model.revealLibraryRoot}
          onApplyMetadataToFiles={model.applyLibraryMetadataToFiles}
          player={player}
        />
      ) : null}

      {activeView === 'ingest' ? (
        <DigitizeView
          disc={model.disc}
          stage={model.stage}
          isBusy={model.isBusy}
          progress={model.progress}
          matches={model.matches}
          selectedMatchId={model.selectedMatchId}
          selectedCandidate={model.selectedCandidate}
          options={model.options}
          bridgeAvailable={model.bridgeAvailable}
          onDetect={model.detectDisc}
          onSelect={model.selectMatch}
          onOptionsChange={model.setOptions}
          onStartRip={model.startRip}
          onSelectManualCandidate={model.useManualCandidate}
          onRipUnknown={model.ripUnknownDisc}
          onNavigateToSettings={() => setActiveView('settings')}
        />
      ) : null}

      {activeView === 'export' ? (
        <div className="view-stack">
          <ExportView
            session={model.session}
            lastExport={model.lastExport}
            isBusy={model.isBusy}
            onExport={model.exportSession}
            onResetSession={model.resetSession}
          />
        </div>
      ) : null}
    </Shell>
    <PlayerBar player={player} />
    </>
  );
}