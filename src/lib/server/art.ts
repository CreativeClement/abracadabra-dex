import sharp from "sharp";
import { artPrefix, maxBytes, type Art } from "../profile";

export class ProfileError extends Error {}

export async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader || Number(request.headers.get("content-length")) > limit) throw new ProfileError("Empty or oversized upload.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new ProfileError("Upload is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function validateArt(input: Buffer, field: Art) {
  if (!input.length || input.length > maxBytes) throw new ProfileError("Select an image up to 2 MB.");
  try {
    const image = sharp(input, {limitInputPixels: 16_777_216, failOn: "warning"});
    const {format, width, height, orientation, pages} = await image.metadata();
    if (!["png","jpeg","webp"].includes(format) || (pages ?? 1) > 1) throw new ProfileError("Use a still PNG, JPG or WebP image.");
    const swapped = (orientation ?? 1) >= 5;
    const ratio = field === "logo" ? 1 : 3;
    if ((swapped ? height : width) !== ratio * (swapped ? width : height))
      throw new ProfileError(field === "logo" ? "Choose a square avatar (1:1)." : "Choose a banner three times as wide as it is tall (3:1).");
    const output = await image.rotate().resize({width:ratio * 512, withoutEnlargement:true}).webp({quality:88}).toBuffer();
    if (output.length > 1_100_000) throw new ProfileError("Use a smaller image.");
    return artPrefix + output.toString("base64");
  } catch (error) {
    if (error instanceof ProfileError) throw error;
    throw new ProfileError("Cannot read this image. Choose a valid PNG, JPG or WebP under 16 megapixels.");
  }
}
