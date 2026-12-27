export function safeEndpoint(value: string) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.pathname.length > 1 &&
      url.href === value &&
      (url.hostname === "fcm.googleapis.com" ||
        url.hostname === "updates.push.services.mozilla.com" ||
        url.hostname.endsWith(".push.apple.com") ||
        url.hostname.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
}
export function pushKey() {
  return process.env.VAPID_PRIVATE_KEY && process.env.PUSH_CRON_SECRET
    ? process.env.VAPID_PUBLIC_KEY
    : undefined;
}
