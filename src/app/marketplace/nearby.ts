type Coordinates = { latitude?: number | null; longitude?: number | null };
export type Point = { latitude: number; longitude: number };

export function hasPin(item: Coordinates): item is Point {
  return (
    typeof item.latitude === "number" &&
    Math.abs(item.latitude) <= 90 &&
    typeof item.longitude === "number" &&
    Math.abs(item.longitude) <= 180
  );
}

export function kilometres(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function distanceLabel(km: number) {
  if (km < 0.1) return "Under 100 m away";
  return "About " + (km < 10 ? km.toFixed(1) : Math.round(km)) + " km away";
}
