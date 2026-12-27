"use client";
import { useEffect, useState } from "react";
import { subscription } from "./push-actions";
import s from "../orders/board.module.css";

function supported() {
  return (
    "Notification" in window &&
    "PushManager" in window &&
    "serviceWorker" in navigator
  );
}

export function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<"loading" | "unsupported" | "on" | "off">(
    "loading",
  );
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    async function check() {
      if (!supported()) return "unsupported" as const;
      const registration =
        await navigator.serviceWorker.getRegistration("/notifications");
      const existing = await registration?.pushManager.getSubscription();
      return existing && (await subscription("check", existing.endpoint))
        ? ("on" as const)
        : ("off" as const);
    }
    check()
      .then((status) => {
        if (current) setState(status);
      })
      .catch(() => {
        if (current) {
          setState("off");
          setNotice("Couldn’t check your subscription. Try again.");
        }
      });
    return () => {
      current = false;
    };
  }, []);
  async function toggle() {
    setBusy(true);
    setNotice("");
    try {
      if (state === "on") {
        const registration =
          await navigator.serviceWorker.getRegistration("/notifications");
        const existing = await registration?.pushManager.getSubscription();
        if (existing) {
          if (!(await subscription("disable", existing.endpoint)))
            throw Error();
          await existing.unsubscribe();
        }
        setState("off");
      } else {
        if ((await Notification.requestPermission()) !== "granted") {
          setNotice(
            "To receive alerts, allow notifications in your browser settings.",
          );
          return;
        }
        await navigator.serviceWorker.register("/order-push.js", {
          scope: "/",
          updateViaCache: "none",
        });
        const { pushManager } = await navigator.serviceWorker.ready;
        let sub = await pushManager.getSubscription();
        if (sub && !(await subscription("check", sub.endpoint))) {
          await sub.unsubscribe();
          sub = null;
        }
        sub ??= await pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
        const keys = sub.toJSON().keys;
        if (
          !(await subscription(
            "enable",
            sub.endpoint,
            keys?.p256dh,
            keys?.auth,
          ))
        )
          throw Error();
        setState("on");
      }
    } catch {
      setNotice("Couldn’t update alerts. Refresh to check this device.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.event}>
      <strong>Device notifications</strong>
      {state === "unsupported" ? (
        <p>
          This browser doesn’t support push alerts. Check updates here instead.
        </p>
      ) : (
        <>
          <p>
            Get a private alert when there’s an order update, even after signing
            out. Use a personal device.
          </p>
          <button
            type="button"
            className="button"
            disabled={busy || state === "loading"}
            onClick={toggle}
          >
            {state === "on" ? "Turn off alerts" : "Turn on alerts"}
          </button>
        </>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
