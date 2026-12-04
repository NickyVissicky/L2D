/**
 * Ad image byte validation.
 *
 * Uploaded image bytes are untrusted. We learned the browser lies about the
 * extension (`.ashx` → `application/octet-stream`), so filename and declared
 * content-type are never the basis of the verdict — only the magic bytes and
 * the size are. Currently accepts real PNGs (`89 50 4e 47 0d 0a 1a 0a`) under
 * a hard byte cap; everything else is rejected.
 */

/** Hard size cap for a player-uploaded ad image. */
export const MAX_AD_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MiB

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type ImageVerdict = { kind: "png"; bytes: number };

/**
 * Validate raw uploaded bytes (a Buffer, not a multipart field object). Throws
 * on any non-PNG content, empty input, or over-cap size — the caller stores
 * nothing in those cases. Filename and content-type are deliberately absent
 * from this function's contract.
 */
export function validateAdImageBytes(buf: Buffer): ImageVerdict {
  if (!buf || buf.length === 0) {
    throw new Error("ad-image: empty upload");
  }
  if (buf.length > MAX_AD_IMAGE_BYTES) {
    throw new Error(
      `ad-image: upload too large (${buf.length} > ${MAX_AD_IMAGE_BYTES} bytes)`,
    );
  }
  const magic = buf.subarray(0, PNG_MAGIC.length);
  if (!magic.equals(PNG_MAGIC)) {
    throw new Error(
      "ad-image: not a PNG (magic bytes mismatch) — extension and content-type are never trusted",
    );
  }
  return { kind: "png", bytes: buf.length };
}
