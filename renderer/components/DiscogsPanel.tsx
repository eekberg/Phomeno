interface DiscogsPanelProps {
  connected: boolean;
}

export function DiscogsPanel({ connected }: DiscogsPanelProps) {
  return (
    <section className="panel">
      <div>
        <div className="eyebrow">Discogs</div>
        <h2>Discogs helps choose the right catalog match</h2>
        <p>
          After a disc is read, this app can show 3 to 5 likely catalog matches. Discogs sign-in will later add
          account-aware details and collection sync, but the match flow itself is the important part here.
        </p>
        <div className="discogs-benefits">
          <div>
            <strong>Already in place</strong>
            <span>Match candidates, release details, and the selected track list in the rip workflow.</span>
          </div>
          <div>
            <strong>Still to build</strong>
            <span>{connected ? 'Connected' : 'OAuth sign-in and collection sync are not wired yet.'}</span>
          </div>
        </div>
      </div>

      <div className="confirm-panel confirm-panel--compact">
        <p>
          The next useful Discogs step is a real sign-in button here. Until then, the app should keep the match
          candidate list visible and central when you are working on a disc.
        </p>
        <button className="button button--primary" type="button" disabled>
          Discogs Sign-In Coming Soon
        </button>
      </div>
    </section>
  );
}