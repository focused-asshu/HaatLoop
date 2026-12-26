"use client";

import { useEffect, useRef, useState } from "react";
import { locate, report } from "./track-actions";
import s from "./board.module.css";

const interval = 15000;
type Pin = NonNullable<Awaited<ReturnType<typeof locate>>>;
type Stop = (message?: string) => void;
let stopPrevious: Stop | undefined;

function Sender({ id }: { id: string }) {
  const stop = useRef<Stop | null>(null);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    function hide() {
      if (document.hidden) stop.current?.();
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop.current?.();
    };
  }, [id]);

  function start() {
    if (!navigator.geolocation || document.hidden) {
      setMessage(
        "Location unavailable. Open this page on a GPS-enabled device.",
      );
      return;
    }
    stopPrevious?.("Sharing stopped because you switched deliveries.");
    let active = true;
    let sent = false;
    let timer: number;
    const finish: Stop = (reason = "Sharing stopped.") => {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      stopPrevious = undefined;
      stop.current = null;
      setSharing(false);
      setMessage(reason);
      // Server actions queue in order, including a stop during an upload.
      if (sent) void report(id, null, null, null).catch(() => {});
    };
    stopPrevious = stop.current = finish;
    setSharing(true);
    setMessage("Getting a location fix…");
    function sample() {
      if (!active || document.hidden) return finish();
      navigator.geolocation.getCurrentPosition(
        async ({ coords: { latitude, longitude, accuracy } }) => {
          if (!active || document.hidden) return finish();
          if (accuracy > 1000)
            return finish("Location too imprecise. Try again outdoors.");
          sent = true;
          const ok = await report(id, latitude, longitude, accuracy).catch(
            () => false,
          );
          if (!active) return;
          if (!ok)
            return finish(
              "Sharing stopped. Check your connection and order status.",
            );
          setMessage("Sharing this device’s location with the buyer.");
          timer = window.setTimeout(sample, interval);
        },
        (error) =>
          finish(
            error.code === 1
              ? "Allow location in browser settings to share."
              : "Couldn’t locate this device. Try again outdoors.",
          ),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
      );
    }
    sample();
  }
  return (
    <div className={s.hold}>
      <strong>Live delivery location</strong>
      <p>
        Only share from the device travelling with this order. The buyer can see
        its precise location. Keep this tab visible. The last pin expires after
        one minute.
      </p>
      <p aria-live="polite">{message}</p>
      <div className={s.row}>
        <button
          type="button"
          className="button"
          onClick={() => (sharing ? stop.current?.() : start())}
        >
          {sharing ? "Stop sharing" : "Share live location"}
        </button>
      </div>
    </div>
  );
}

function Receiver({ id }: { id: string }) {
  const [pin, setPin] = useState<Pin | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let sequence = 0;
    let timer: number;
    let expiry: number;
    async function check() {
      const request = ++sequence;
      window.clearTimeout(timer);
      if (document.hidden) {
        setPin(null);
        return;
      }
      try {
        const point = await locate(id);
        if (sequence !== request) return;
        const age = point ? Date.now() - Date.parse(point.updated_at) : NaN;
        window.clearTimeout(expiry);
        if (point && age >= -5000 && age < 60000) {
          setPin(point);
          expiry = window.setTimeout(
            () => setPin(null),
            60000 - Math.max(0, age),
          );
        } else setPin(null);
        setFailed(false);
      } catch {
        if (sequence !== request) return;
        setPin(null);
        setFailed(true);
      }
      timer = window.setTimeout(check, interval);
    }
    void check();
    document.addEventListener("visibilitychange", check);
    return () => {
      sequence++;
      window.clearTimeout(timer);
      window.clearTimeout(expiry);
      document.removeEventListener("visibilitychange", check);
    };
  }, [id]);
  return (
    <div className={s.hold}>
      <strong>Live delivery location</strong>
      {pin ? (
        <>
          <p>
            Updated{" "}
            <time dateTime={pin.updated_at}>
              {new Date(pin.updated_at).toLocaleTimeString("en-IN")}
            </time>{" "}
            · GPS accuracy about {Math.ceil(pin.accuracy)} m
          </p>
          <div className={s.row}>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${pin.latitude},${pin.longitude}`}
              target="_blank"
              rel="noreferrer"
              referrerPolicy="no-referrer"
            >
              View latest pin in Google Maps ↗
            </a>
          </div>
        </>
      ) : (
        <p>
          {failed ? "Unable to check location." : "No recent location shared."}{" "}
          Checking every 15 seconds while visible.
        </p>
      )}
    </div>
  );
}

export function Tracking({ id, vendor }: { id: string; vendor: boolean }) {
  return vendor ? <Sender key={id} id={id} /> : <Receiver key={id} id={id} />;
}
