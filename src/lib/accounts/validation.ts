import type { ApplicationInput } from "./types";
export function parseApplication(form: FormData): ApplicationInput | null {
  function get(key: string) {
    const v = form.get(key);
    return typeof v === "string" ? v.trim() : "";
  }
  const stallName = get("stallName"),
    market = get("market"),
    city = get("city"),
    state = get("state"),
    phone = get("phone"),
    pincode = get("pincode");
  const pickup = get("pickup") === "on",
    delivery = get("delivery") === "on";
  if (
    ![stallName, market, city, state].every(
      (v) => v.length >= 2 && v.length <= 80 && !/\p{Cc}/u.test(v),
    ) ||
    !/^\d{6}$/.test(pincode) ||
    pincode.startsWith("0") ||
    !/^[6-9]\d{9}$/.test(phone) ||
    !(pickup || delivery) ||
    get("consent") !== "on"
  )
    return null;
  return { stallName, market, city, state, pincode, phone, pickup, delivery };
}
