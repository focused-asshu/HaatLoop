import { Produce } from "./produce";
import styles from "./market-art.module.css";

export function MarketArt() {
  return (
    <div
      className={`market-art ${styles.scene}`}
      role="img"
      aria-label="Original illustration of a market basket filled with vegetables beneath a striped awning"
    >
      <svg className={styles.dawn} viewBox="0 0 400 90" aria-hidden="true">
        <g className={styles.sun} fill="var(--background)">
          <path d="M152 90a48 48 0 0 1 96 0Z" />
          <g stroke="var(--background)" strokeWidth="3" strokeLinecap="round">
            {Array.from({ length: 11 }, (_, i) => (
              <path
                key={i}
                transform={`rotate(${(i - 5) * 15} 200 90)`}
                d={i % 2 ? "M200 31V13" : "M200 31V22"}
              />
            ))}
          </g>
        </g>
      </svg>
      <svg
        className={`awning ${styles.canopy}`}
        viewBox="0 0 480 110"
        aria-hidden="true"
      >
        {[0, 80, 160, 240, 320, 400].map((x, index) => (
          <path
            key={x}
            fill={index % 2 === 0 ? "var(--primary)" : "var(--background)"}
            d={`M${x} 0h80v70a40 40 0 0 1-80 0Z`}
          />
        ))}
      </svg>
      <div className={`basket-produce ${styles.harvest}`} aria-hidden="true">
        <Produce kind="greens" />
        <Produce kind="brinjal" />
        <Produce kind="tomato" />
        <Produce kind="lemon" />
      </div>
      <svg
        className={styles.glints}
        viewBox="0 0 400 100"
        aria-hidden="true"
        fill="var(--background)"
      >
        <path d="M25 51q1 14 12 15-11 1-12 15-1-14-12-15 11-1 12-15Z" />
        <path d="M374 12q1 18 14 19-13 1-14 19-1-18-14-19 13-1 14-19Z" />
        <path d="M352 0q1 10 8 11-7 1-8 11-1-10-8-11 7-1 8-11Z" />
      </svg>
      <svg
        className={`basket ${styles.crate}`}
        viewBox="0 0 400 180"
        aria-hidden="true"
      >
        <ellipse
          cx="201"
          cy="164"
          rx="177"
          ry="10"
          fill="var(--earth)"
          opacity=".25"
        />
        <path d="M20 20h360l-34 140H54Z" fill="var(--primary)" />
        <g stroke="var(--secondary)" strokeWidth="5">
          <path d="m76 30 16 118m42-118 8 118m58-118v118m65-118-8 118m65-118-16 118M40 65h320M49 111h302" />
        </g>
        <path d="M25 34h350l-2 10H27Z" fill="black" opacity=".18" />
        <rect
          x="12"
          y="13"
          width="376"
          height="22"
          rx="5"
          fill="var(--primary)"
        />
        <path
          d="M23 17h354"
          stroke="var(--background)"
          strokeOpacity=".24"
          strokeWidth="2"
        />
        <g fill="var(--secondary)">
          <circle cx="29" cy="25" r="3" />
          <circle cx="371" cy="25" r="3" />
        </g>
      </svg>
      <div className={`art-ticket ${styles.price}`} aria-hidden="true">
        Tomatoes
        <br />
        <strong>Demo · ₹40 / kg</strong>
      </div>
      <span className="art-caption">
        An illustration of the idea, not live stock.
      </span>
    </div>
  );
}
