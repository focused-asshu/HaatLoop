import { MarketScene } from "./market-scene";
export function Story() {
  return (
    <section className="story dark-section scalloped">
      <div className="story-grid container">
        <div>
          <p className="eyebrow">01 / The idea behind HaatLoop</p>
          <h2>
            Closing time.
            <br />
            <em>Almost dinner time.</em>
          </h2>
          <p className="lead">
            A vendor has a few kilos of tomatoes left. A family nearby is
            deciding what to cook. What if they could find each other before the
            stall closes?
          </p>
          <p className="hypothesis">
            This is an illustrative story. We haven’t conducted customer
            research yet.
          </p>
        </div>
        <MarketScene />
        <div
          className="gap-diagram"
          aria-label="The idea: connect late-day vendor stock with nearby buyers through stall pickup or home delivery"
        >
          <span>
            At the stall
            <br />
            <strong>Suitable stock</strong>
          </span>
          <span className="gap-clock">
            <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M24 11v14l9 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
            Pickup or home delivery
          </span>
          <span>
            Just around the corner
            <br />
            <strong>A possible buyer</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
