import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileAudio, faMicrophone } from '@fortawesome/free-solid-svg-icons';

type ClickRemoval = 'off' | 'light' | 'balanced' | 'strong';
type SilenceSensitivity = 'low' | 'medium' | 'high';
type NormalizationMode = 'off' | 'album';
type SplitAggressiveness = 'conservative' | 'balanced' | 'strict';

interface ProcessingConfig {
  clickRemoval: ClickRemoval;
  silenceSensitivity: SilenceSensitivity;
  normalization: NormalizationMode;
  splitAggressiveness: SplitAggressiveness;
}

const defaultConfig: ProcessingConfig = {
  clickRemoval: 'balanced',
  silenceSensitivity: 'medium',
  normalization: 'album',
  splitAggressiveness: 'balanced'
};

export function VinylTapePane() {
  const [sourceFile, setSourceFile] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [config, setConfig] = useState<ProcessingConfig>(defaultConfig);

  return (
    <div className="pane-stack">
      <section className="panel">
        <div className="panel__header">
          <div>
            <div className="eyebrow">Step 1</div>
            <h2>Provide a source recording</h2>
          </div>
          <p>Import an existing file or record directly from a connected input device.</p>
        </div>

        <div className="source-options">
          <div className="source-option">
            <div className="source-option__icon">
              <FontAwesomeIcon icon={faFileAudio} />
            </div>
            <div>
              <strong>Import file</strong>
              <span>WAV, FLAC, or AIFF</span>
            </div>
            <button className="button button--primary" type="button">
              Browse…
            </button>
          </div>

          <div className="source-option source-option--or">or</div>

          <div className="source-option">
            <div className="source-option__icon source-option__icon--muted">
              <FontAwesomeIcon icon={faMicrophone} />
            </div>
            <div>
              <strong>Record in app</strong>
              <span>Capture from a connected input device</span>
            </div>
            <button className="button" type="button" disabled>
              Coming soon
            </button>
          </div>
        </div>

        {sourceFile ? (
          <div className="source-loaded">
            <strong>{sourceFile}</strong>
            <span>File loaded — ready to configure processing below</span>
            <button
              className="button button--ghost source-loaded__clear"
              type="button"
              onClick={() => setSourceFile(null)}
            >
              Remove
            </button>
          </div>
        ) : (
          <div
            className={`drop-zone${isDragOver ? ' drop-zone--over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const file = e.dataTransfer.files[0];
              if (file) setSourceFile(file.name);
            }}
          >
            <span>Drag a WAV / FLAC / AIFF file here</span>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel__header">
          <div>
            <div className="eyebrow">Step 2</div>
            <h2>Configure the processing pipeline</h2>
          </div>
          <p>
            These settings apply to the whole recording. You can adjust individual marker positions manually
            after analysis runs.
          </p>
        </div>

        <div className="settings-grid">
          <label className="field">
            <span>Click &amp; pop removal</span>
            <select
              value={config.clickRemoval}
              onChange={(e) => setConfig({ ...config, clickRemoval: e.target.value as ClickRemoval })}
            >
              <option value="off">Off</option>
              <option value="light">Light</option>
              <option value="balanced">Balanced</option>
              <option value="strong">Strong</option>
            </select>
          </label>

          <label className="field">
            <span>Silence detection sensitivity</span>
            <select
              value={config.silenceSensitivity}
              onChange={(e) => setConfig({ ...config, silenceSensitivity: e.target.value as SilenceSensitivity })}
            >
              <option value="low">Low — only very obvious gaps</option>
              <option value="medium">Medium</option>
              <option value="high">High — catches subtle gaps</option>
            </select>
          </label>

          <label className="field">
            <span>Normalization</span>
            <select
              value={config.normalization}
              onChange={(e) => setConfig({ ...config, normalization: e.target.value as NormalizationMode })}
            >
              <option value="off">Off</option>
              <option value="album">Album loudness (recommended)</option>
            </select>
          </label>

          <label className="field">
            <span>Split aggressiveness</span>
            <select
              value={config.splitAggressiveness}
              onChange={(e) => setConfig({ ...config, splitAggressiveness: e.target.value as SplitAggressiveness })}
            >
              <option value="conservative">Conservative — prefer fewer splits</option>
              <option value="balanced">Balanced</option>
              <option value="strict">Strict — split at every candidate gap</option>
            </select>
          </label>
        </div>
      </section>

      <section className="panel panel--split">
        <div>
          <div className="eyebrow">Step 3</div>
          <h2>Analyze and detect track boundaries</h2>
          <p>
            The app scans the recording for silence gaps and cross-references Discogs track durations to
            suggest where to split. You can then adjust markers before exporting.
          </p>
        </div>
        <div className="confirm-panel">
          <button className="button button--primary" type="button" disabled={!sourceFile}>
            {sourceFile ? 'Analyze Recording' : 'Load a source file first'}
          </button>
        </div>
      </section>
    </div>
  );
}
