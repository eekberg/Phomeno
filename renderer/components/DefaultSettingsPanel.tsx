import type { RipOptions } from '../../core/utils/contracts';

interface DefaultSettingsPanelProps {
  options: RipOptions;
  onOptionsChange: (options: RipOptions) => void;
}

export function DefaultSettingsPanel({ options, onOptionsChange }: DefaultSettingsPanelProps) {
  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <div className="eyebrow">Default rip settings</div>
          <h2>Use these settings for each disc unless you change them</h2>
        </div>
        <p>These choices are saved locally and reused the next time you open the app.</p>
      </div>

      <div className="settings-grid">
        <label className="field">
          <span>Default output format</span>
          <select
            value={options.format}
            onChange={(event) => onOptionsChange({ ...options, format: event.target.value as RipOptions['format'] })}
          >
            <option value="mp3">MP3</option>
            <option value="flac">FLAC</option>
          </select>
        </label>

        <div className="field settings-grid__wide">
          <span>Default save location</span>
          <div className="path-picker">
            <input
              type="text"
              value={options.libraryRoot}
              onChange={(event) => onOptionsChange({ ...options, libraryRoot: event.target.value })}
              placeholder="Where ripped discs are written"
            />
            <button
              type="button"
              className="button"
              onClick={async () => {
                if (typeof window.dubRipper === 'undefined') return;
                const picked = await window.dubRipper.pickDirectory(options.libraryRoot);
                if (picked) onOptionsChange({ ...options, libraryRoot: picked });
              }}
            >
              Browse…
            </button>
          </div>
        </div>

        <label className="field settings-grid__wide">
          <span>Discogs personal access token</span>
          <input
            type="password"
            placeholder="Paste your Discogs token here to enable real catalog matching"
            value={options.discogsToken}
            onChange={(event) => onOptionsChange({ ...options, discogsToken: event.target.value })}
          />
        </label>

        <label className="checkbox-field settings-check">
          <input
            type="checkbox"
            checked={options.normalizeFeaturing}
            onChange={(event) => onOptionsChange({ ...options, normalizeFeaturing: event.target.checked })}
          />
          <span>Normalize featuring credits like “feat.” / “ft.”</span>
        </label>

        <label className="checkbox-field settings-check">
          <input
            type="checkbox"
            checked={options.keepDiscogsGenres}
            onChange={(event) => onOptionsChange({ ...options, keepDiscogsGenres: event.target.checked })}
          />
          <span>Keep genre values from the matched Discogs entry</span>
        </label>

        <label className="checkbox-field settings-check settings-grid__wide">
          <input
            type="checkbox"
            checked={options.preferCleanTitles}
            onChange={(event) => onOptionsChange({ ...options, preferCleanTitles: event.target.checked })}
          />
          <span>Prefer cleaned track titles when writing tags and filenames</span>
        </label>
      </div>
    </section>
  );
}