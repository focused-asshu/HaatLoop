export type InventoryItem = {
  id: string;
  name: string;
  unit: "kg" | "piece" | "bunch";
  quantity: number;
  pricePaise: number;
  active: boolean;
  version: number;
};

export type InventoryInput = Omit<InventoryItem, "id" | "version">;

export function parseItem(form: FormData): InventoryInput | null {
  function field(key: string) {
    const values = form.getAll(key);
    return values.length === 1 && typeof values[0] === "string"
      ? values[0].trim()
      : "";
  }
  const name = field("name");
  const unit = field("unit");
  const quantity = field("quantity");
  const price = field("price");
  const active = field("active") === "on";
  if (
    name.length < 2 ||
    name.length > 60 ||
    /\p{Cc}/u.test(name) ||
    (unit !== "kg" && unit !== "piece" && unit !== "bunch") ||
    !/^\d{1,4}$/.test(quantity) ||
    !/^(?:\d{1,5}(?:\.\d{1,2})?|\.\d{1,2})$/.test(price) ||
    (form.has("active") && !active)
  )
    return null;

  // Parse integer paise directly so decimal inputs never need rounding.
  const [rupees, fraction = ""] = price.split(".");
  const pricePaise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  if (!pricePaise) return null;
  return { name, unit, quantity: Number(quantity), pricePaise, active };
}
