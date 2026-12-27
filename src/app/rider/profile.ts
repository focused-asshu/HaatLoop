export type Rider = {
  name: string;
  phone: string;
  city: string;
  status: "pending" | "approved" | "rejected";
  available: boolean;
};

export function application(form: FormData) {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const rname = text("name"),
    rcity = text("city"),
    rphone = text("phone");
  if (
    rname.length < 2 ||
    rname.length > 80 ||
    rcity.length < 2 ||
    rcity.length > 80 ||
    !/^[6-9]\d{9}$/.test(rphone) ||
    text("consent") !== "yes"
  )
    return null;
  return { rname, rcity, rphone };
}
