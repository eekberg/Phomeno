import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGear,
  faBug,
  faMinus,
  faUpRightAndDownLeftFromCenter,
  faDownLeftAndUpRightToCenter,
  faXmark,
  faCompactDisc
} from '@fortawesome/free-solid-svg-icons';

export type AppView = 'ingest' | 'library' | 'overview' | 'export' | 'settings';

interface SessionPanelProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
}

const tabDescriptions: Partial<Record<AppView, string>> = {
  library: 'Browse music by album or artist and edit file metadata',
  ingest: 'Detect the disc, choose a match, start ripping',
  overview: 'Current disc match and batch status',
  export: 'Write out the batch log and reset the queue'
};

export function SessionPanel({ activeView, onSelectView }: SessionPanelProps) {
  const canControlWindow = typeof window !== 'undefined' && typeof window.dubRipper?.minimizeWindow === 'function';
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!canControlWindow) {
      return;
    }

    void window.dubRipper.getWindowState().then((state) => setIsMaximized(state.isMaximized));
    return window.dubRipper.onWindowState((state) => setIsMaximized(state.isMaximized));
  }, [canControlWindow]);

  return (
    <div className="tabbar">
      <div
        className="titlebar"
        onDoubleClick={() => {
          if (!canControlWindow) {
            return;
          }

          void window.dubRipper.toggleMaximizeWindow().then((state) => setIsMaximized(state.isMaximized));
        }}
      >
        <div className="titlebar__brand">
          <div className="titlebar__icon" aria-hidden="true">
            <FontAwesomeIcon icon={faCompactDisc} />
          </div>
          <div className="tabbar__brand">
            <h1>DubRipper</h1>
          </div>
        </div>

        <div className="titlebar__actions">
          <button
            className="titlebar__button"
            type="button"
            aria-label="Toggle developer tools"
            disabled={!canControlWindow}
            onClick={() => void window.dubRipper.toggleDevTools()}
          >
            <FontAwesomeIcon icon={faBug} />
          </button>
          <button
            className="titlebar__button"
            type="button"
            aria-label="Minimize window"
            disabled={!canControlWindow}
            onClick={() => void window.dubRipper.minimizeWindow()}
          >
            <FontAwesomeIcon icon={faMinus} />
          </button>
          <button
            className="titlebar__button"
            type="button"
            aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
            disabled={!canControlWindow}
            onClick={() => void window.dubRipper.toggleMaximizeWindow().then((state) => setIsMaximized(state.isMaximized))}
          >
            <FontAwesomeIcon icon={isMaximized ? faDownLeftAndUpRightToCenter : faUpRightAndDownLeftFromCenter} />
          </button>
          <button
            className="titlebar__button titlebar__button--close"
            type="button"
            aria-label="Close window"
            disabled={!canControlWindow}
            onClick={() => void window.dubRipper.closeWindow()}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>
      </div>

      <nav className="tabbar__nav" aria-label="Primary">
        <button
          type="button"
          className={`tabbar__tab${activeView === 'library' ? ' tabbar__tab--active' : ''}`}
          onClick={() => onSelectView('library')}
          title={tabDescriptions.library}
        >
          Library
        </button>

        <div
          className={`tabbar__group${
            activeView === 'ingest' || activeView === 'overview' || activeView === 'export' ? ' tabbar__group--active' : ''
          }`}
          role="group"
          aria-label="Digitize session"
        >
          <button
            type="button"
            className={`tabbar__tab tabbar__tab--grouped${activeView === 'ingest' ? ' tabbar__tab--active' : ''}`}
            onClick={() => onSelectView('ingest')}
            title={tabDescriptions.ingest}
          >
            Digitize
          </button>
          <button
            type="button"
            className={`tabbar__tab tabbar__tab--grouped${activeView === 'overview' ? ' tabbar__tab--active' : ''}`}
            onClick={() => onSelectView('overview')}
            title={tabDescriptions.overview}
          >
            Overview
          </button>
          <button
            type="button"
            className={`tabbar__tab tabbar__tab--grouped${activeView === 'export' ? ' tabbar__tab--active' : ''}`}
            onClick={() => onSelectView('export')}
            title={tabDescriptions.export}
          >
            Export Batch
          </button>
        </div>

        <button
          className={`tabbar__tab tabbar__tab--settings${activeView === 'settings' ? ' tabbar__tab--active' : ''}`}
          type="button"
          aria-label="Open settings"
          title="Settings"
          onClick={() => onSelectView('settings')}
        >
          <FontAwesomeIcon icon={faGear} />
        </button>
      </nav>
    </div>
  );
}