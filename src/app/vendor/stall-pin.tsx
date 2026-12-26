"use client";

import { useState } from "react";
import { updatePin, type Pin } from "./stall-location";
import s from "./inventory.module.css";

export function StallPin({ pin }: { pin?: Pin | null }) {
  const [draft, setDraft] = useState<(Pin & { accuracy: number }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  function locate() {
    if (!navigator.geolocation) {
      setNotice("Location is unavailable on this device.");
      return;
    }
    setBusy(true);
    setNotice("Finding your position…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setDraft({
          latitude: Number(coords.latitude.toFixed(5)),
          longitude: Number(coords.longitude.toFixed(5)),
          accuracy: Math.ceil(coords.accuracy),
        });
        setBusy(false);
        setNotice("Preview only. Publish only if this is your stall.");
      },
      () => {
        setBusy(false);
        setNotice(
          "Couldn’t locate your stall. Check location permission and try again.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }
  async function save(next: Pin | null) {
    setBusy(true);
    setNotice("Saving…");
    try {
      if (!(await updatePin(next))) throw Error();
      setDraft(null);
      setNotice(next ? "Public stall pin saved." : "Stall pin removed.");
    } catch {
      setNotice("Couldn’t verify the change. Refresh and check your pin.");
    } finally {
      setBusy(false);
    }
  }
  const point = draft ?? pin;
  return (
    <details className={s.pin}>
      <summary>
        Public stall pin ·{" "}
        {pin === undefined ? "Unavailable" : pin ? "Published" : "Optional"}
      </summary>
      {pin === undefined ? (
        <p>Couldn’t load your pin. Refresh to try again.</p>
      ) : (
        <>
          <p>
            Stand at your stall. Publishing shares this exact spot with everyone
            browsing your listings. Never publish a private home address.
          </p>
          {point && (
            <p>
              {draft ? "Preview" : "Published"} · {point.latitude},{" "}
              {point.longitude}
              {draft && " · Accuracy about " + draft.accuracy + " m"}{" "}
              <a
                className="text-link"
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  point.latitude +
                  "," +
                  point.longitude
                }
              >
                Check on Google Maps ↗
              </a>
            </p>
          )}
          <div className={s.actions}>
            {draft ? (
              <>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() =>
                    save({
                      latitude: draft.latitude,
                      longitude: draft.longitude,
                    })
                  }
                >
                  Publish public pin
                </button>
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    setDraft(null);
                    setNotice("");
                  }}
                >
                  Discard preview
                </button>
              </>
            ) : (
              <>
                <button className="button" disabled={busy} onClick={locate}>
                  Preview my location
                </button>
                {pin && (
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => save(null)}
                  >
                    Remove public pin
                  </button>
                )}
              </>
            )}
          </div>
          <p role="status">{notice}</p>
        </>
      )}
    </details>
  );
}
