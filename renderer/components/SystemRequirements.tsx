import { useCallback, useEffect, useState } from 'react';

interface DetectedToolInfo {
  command: string;
  displayName: string;
  purpose: 'toc' | 'rip';
  available: boolean;
  version?: string;
  priority: number;
  notes?: string;
  installHint: string;
}

const PURPOSE_LABELS: Record<DetectedToolInfo['purpose'], string> = {
  toc: 'Disc identification (TOC)',
  rip: 'Audio extraction (ripping)'
};

export function SystemRequirements() {
  const [tools, setTools] = useState<DetectedToolInfo[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const api = (window as any).dubRipper;
      if (!api?.detectTools) {
        setError('Tool detection bridge unavailable.');
        return;
      }
      const result: DetectedToolInfo[] = await api.detectTools();
      setTools(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const grouped: Record<DetectedToolInfo['purpose'], DetectedToolInfo[]> = { toc: [], rip: [] };
  (tools ?? []).forEach((t) => grouped[t.purpose].push(t));
  (Object.keys(grouped) as Array<DetectedToolInfo['purpose']>).forEach((k) => {
    grouped[k].sort((a, b) => b.priority - a.priority);
  });

  return (
    <section className="panel">
      <div className="panel__header">
        <div>
          <div className="eyebrow">System</div>
          <h2>External tools</h2>
        </div>
        <p>
          DubRipper uses a few small command-line helpers for talking to your CD drive. You only need <strong>one</strong> tool
          per category; the highest-priority installed option is selected automatically.
        </p>
      </div>

      <div className="tool-actions">
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Re-checking…' : 'Re-check tools'}
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      {(['toc', 'rip'] as const).map((purpose) => {
        const list = grouped[purpose];
        const anyAvailable = list.some((t) => t.available);
        return (
          <div key={purpose} className="tool-group">
            <div className="tool-group__heading">
              <h3>{PURPOSE_LABELS[purpose]}</h3>
              <span className={anyAvailable ? 'tool-status tool-status--ok' : 'tool-status tool-status--missing'}>
                {anyAvailable ? 'Ready' : 'Missing'}
              </span>
            </div>
            {list.length === 0 && <p className="muted">No known tools registered.</p>}
            <ul className="tool-list">
              {list.map((t) => (
                <li key={t.command} className={`tool-row ${t.available ? 'tool-row--ok' : 'tool-row--missing'}`}>
                  <div className="tool-row__main">
                    <span className="tool-row__icon">{t.available ? '✓' : '○'}</span>
                    <div>
                      <div className="tool-row__title">
                        <strong>{t.displayName}</strong>
                        {t.available && t.version && <span className="tool-row__version">{t.version}</span>}
                      </div>
                      {t.notes && <div className="tool-row__notes">{t.notes}</div>}
                      {!t.available && t.installHint && (
                        <pre className="tool-row__install"><code>{t.installHint}</code></pre>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
