import type { RipOptions } from '../../core/utils/contracts';
import { SystemRequirements } from '../components/SystemRequirements';

interface SettingsViewProps {
  options: RipOptions;
  onOptionsChange: (options: RipOptions) => void;
}

export function SettingsView({ options, onOptionsChange }: SettingsViewProps) {
  return (
    <div className="view-stack settings-page">
      <section className="panel">
        <div className="panel__header">
          <div>
            <div className="eyebrow">Output</div>
            <h2>Where and how to save ripped audio</h2>
          </div>
          <p>These settings apply to every disc ripped in this session unless overridden per-disc.</p>
        </div>

        <div className="settings-grid">
          <label className="field">
            <span>Audio format</span>
            <select
              value={options.format}
              onChange={(event) => onOptionsChange({ ...options, format: event.target.value as RipOptions['format'] })}
            >
              <option value="mp3">MP3 (smaller files, broad compatibility)</option>
              <option value="flac">FLAC (lossless, larger files)</option>
            </select>
          </label>

          <div className="field settings-grid__wide">
            <span>Library root folder</span>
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
            <small className="field__hint">Defaults to your OS music folder. Each rip is saved under <code>{'<root>/Artist/Year - Album'}</code>.</small>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel__header">
          <div>
            <div className="eyebrow">Catalog integration</div>
            <h2>Discogs API access</h2>
          </div>
          <p>A personal access token lets the app search the Discogs catalog for metadata. Without one, only MusicBrainz results are returned.</p>
        </div>

        <div className="settings-grid">
          <label className="field settings-grid__wide">
            <span>Personal access token</span>
            <input
              type="password"
              placeholder="Paste your Discogs token here"
              value={options.discogsToken}
              onChange={(event) => onOptionsChange({ ...options, discogsToken: event.target.value })}
            />
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="panel__header">
          <div>
            <div className="eyebrow">Tagging behaviour</div>
            <h2>How metadata is written to files</h2>
          </div>
          <p>These options affect the ID3/FLAC tags written to each ripped track and the filenames generated on disk.</p>
        </div>

        <div className="settings-grid">
          <label className="checkbox-field settings-check">
            <input
              type="checkbox"
              checked={options.normalizeFeaturing}
              onChange={(event) => onOptionsChange({ ...options, normalizeFeaturing: event.target.checked })}
            />
            <span>Normalize featuring credits — unify "feat.", "ft.", "featuring" into a consistent form</span>
          </label>

          <label className="checkbox-field settings-check">
            <input
              type="checkbox"
              checked={options.keepDiscogsGenres}
              onChange={(event) => onOptionsChange({ ...options, keepDiscogsGenres: event.target.checked })}
            />
            <span>Write Discogs genre tags to files</span>
          </label>

          <label className="checkbox-field settings-check settings-grid__wide">
            <input
              type="checkbox"
              checked={options.preferCleanTitles}
              onChange={(event) => onOptionsChange({ ...options, preferCleanTitles: event.target.checked })}
            />
            <span>Prefer cleaned track titles — strip bracketed notes like "[Original Mix]" from tags and filenames</span>
          </label>

          <label className="checkbox-field settings-check">
            <input
              type="checkbox"
              checked={options.addToDiscogsCollection}
              onChange={(event) => onOptionsChange({ ...options, addToDiscogsCollection: event.target.checked })}
            />
            <span>Automatically mark ripped releases for Discogs collection sync</span>
          </label>
        </div>
      </section>

      <SystemRequirements />
    </div>
  );
}
