import sharp from "sharp";
import { maxUploadBytes } from "./inventory-model";

// Undefined leaves the existing image untouched. Null explicitly clears it.
export async function productPhoto(form: FormData) {
  const file = form.get("photo");
  const remove = form.get("removePhoto") === "on";
  if (form.getAll("photo").length > 1 || typeof file === "string")
    throw new Error("Invalid upload");
  if (!file || (!file.size && !file.name)) return remove ? null : undefined;
  if (remove || !file.size || file.size > maxUploadBytes)
    throw new Error("Invalid upload");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!(
    (file.type === "image/jpeg" && bytes.readUInt16BE(0) === 0xffd8) ||
    (file.type === "image/png" && bytes.readUInt32BE(0) === 0x89504e47) ||
    (file.type === "image/webp" &&
      bytes.toString("latin1", 0, 4) === "RIFF" &&
      bytes.toString("latin1", 8, 12) === "WEBP")
  ))
    throw new Error("Unsupported image");
  const source = sharp(bytes, {
    limitInputPixels: 24_000_000,
    failOn: "warning",
  });
  const { pages } = await source.metadata();
  if (pages && pages > 1) throw new Error("Animated image");
  // Re-encode pixels only. Never retain EXIF location or other metadata.
  const jpeg = await source
    .autoOrient()
    .resize(360, 360, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 70 })
    .toBuffer();
  const url = "data:image/jpeg;base64," + jpeg.toString("base64");
  if (url.length > 100000) throw new Error("Image too large");
  return url;
}
