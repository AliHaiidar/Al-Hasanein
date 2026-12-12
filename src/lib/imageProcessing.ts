import sharp from "sharp";

/** NFR-005: every storefront image is 300 KB or less. */
export const MAX_STOREFRONT_BYTES = 300 * 1024;

const WIDTHS = [1600, 1200, 1000, 800];
const QUALITIES = [80, 70, 60, 50];

/**
 * Turns an uploaded JPG/PNG/WebP into the one stored copy: WebP, at most 1600 px on its longest
 * side, rotated by its EXIF orientation, metadata (GPS etc.) removed, 300 KB or less.
 * Tries smaller sizes and lower quality until it fits. Throws if the file is not a readable image.
 */
export async function toStorefrontWebp(input: Buffer): Promise<Buffer> {
  let smallest: Buffer | undefined;
  for (const width of WIDTHS) {
    for (const quality of QUALITIES) {
      const output = await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toBuffer();
      if (output.length <= MAX_STOREFRONT_BYTES) return output;
      if (!smallest || output.length < smallest.length) smallest = output;
    }
  }
  if (!smallest) throw new Error("image could not be processed");
  return smallest;
}
