export type OrderInput = {
  items: { id: string; quantity: number; price_paise: number }[];
  method: "pickup" | "delivery";
  slot: string;
  address: string;
  phone: string;
  request_id: string;
};
export type OrderStatus =
  | "expired"
  | "pending"
  | "accepted"
  | "ready"
  | "dispatched"
  | "completed"
  | "cancelled"
  | "rejected";
export type Order = Omit<OrderInput, "items"> & {
  payment_state?: "offline" | "processing" | "paid";
  payment_link_id?: string | null;
  rider_id?: string | null;
  rider_status?: string | null;
  rider_name?: string | null;
  eta_at?: string | null;
  id: string;
  buyer_id: string;
  owner_id: string;
  stall_name: string;
  market: string;
  city: string;
  items: (OrderInput["items"][number] & { name: string; unit: string })[];
  total_paise: number;
  status: OrderStatus;
  created_at: string;
};
export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function parseOrder(form: FormData): OrderInput | null {
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const method = field("method"),
    phone = field("phone"),
    address = method === "delivery" ? field("address") : "",
    slot = field("slot"),
    request_id = field("request_id"),
    raw = field("items");
  const delay = Date.parse(slot) - Date.now();
  if (
    !uuid.test(request_id) ||
    !/^([6-9]\d{9})$/.test(phone) ||
    !slot.endsWith("Z") ||
    !(delay >= 3600000 && delay <= 604800000) ||
    raw.length > 8000 ||
    (method !== "pickup" && method !== "delivery") ||
    (method === "delivery" &&
      (address.length < 10 || address.length > 300 || address.includes("\0")))
  )
    return null;
  try {
    const lines = JSON.parse(raw);
    if (!Array.isArray(lines) || !lines.length || lines.length > 30)
      return null;
    const seen = new Set<string>();
    const items: OrderInput["items"] = [];
    for (const { id, quantity, price_paise } of lines) {
      if (
        typeof id !== "string" ||
        !uuid.test(id) ||
        seen.has(id.toLowerCase()) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 9999 ||
        !Number.isInteger(price_paise) ||
        price_paise < 1 ||
        price_paise > 9999999
      )
        return null;
      seen.add(id.toLowerCase());
      items.push({ id, quantity, price_paise });
    }
    return { items, method, phone, address, slot, request_id };
  } catch {
    return null;
  }
}
