import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { canonicalJson } from "@scenurgy/contracts";
import { discover, measure, type Card } from "../apps/client/gallery/catalog";
import { galleryPresetValues } from "../apps/client/gallery/default-preview-catalog";
import { authoredPicture } from "../apps/client/gallery/preview-picture";
import { createThumbnail } from "../apps/client/gallery/rendering/thumbnail";
import { initialLook } from "../apps/client/gallery/wardrobe";
import {
  buildPreview,
  discoverWardrobe,
  type WardrobeModule,
} from "../apps/client/gallery/wardrobe-registry";

// The CLI imports this module in one Vite runner. Keep discovery and all
// lazy builder imports inside it; closing the runner after discovery alone
// would leave an async provider with no module graph for its actual build.
const registry = await discoverWardrobe(
  discover(import.meta.glob<{ default: readonly GalleryBuilder[] }>("../asset-packs/*/gallery.ts")),
  import.meta.glob<WardrobeModule>("../asset-packs/*/wearables.ts"),
);
if (registry.catalog.warnings.length) throw Error(registry.catalog.warnings.join("\n"));
const width = 384,
  height = 240;

/** @param value - Byte string or exact UTF-8 input. @returns Lowercase digest. */
function sha(value: Uint8Array | string) {
  return createHash("sha256").update(value).digest("hex");
}

/** @param n - PNG unsigned field. @returns Four network-order bytes. */
function word(n: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
}

/** @param tag - Four ASCII bytes. @param payload - Bytes after the tag.
 * @returns A length-prefixed PNG chunk including the tag and data CRC. */
function chunk(tag: string, payload: Buffer) {
  const body = Buffer.concat([Buffer.from(tag, "ascii"), payload]);
  return Buffer.concat([word(payload.length), body, word(crc32(body))]);
}

/** @param rgba - The exact unpremultiplied Gallery frame, including alpha.
 * @returns A transparent PNG, not a browser screenshot. Encode Sub deltas
 * from each pixel's left neighbour, without choosing a backdrop or tint. */
function png(rgba: Uint8Array) {
  const stride = width * 4;
  if (rgba.length !== height * stride) throw Error("Invalid cover frame");
  const rows = Buffer.alloc((stride + 1) * height);
  let visible = false;
  for (let y = 0; y < height; y++) {
    const src = y * stride,
      dest = y * (stride + 1);
    rows[dest] = 1;
    for (let i = 0; i < stride; i++) {
      const v = Number(rgba[src + i]);
      // Reject an empty frame, including the rasterizer's alpha<=48
      // contact shadow; sparse points are legitimate sky/stellar covers.
      if ((i & 3) === 3 && v > 48) visible = true;
      rows[dest + i + 1] = (v - (i < 4 ? 0 : Number(rgba[src + i - 4]))) & 255;
    }
  }
  if (!visible) throw Error("No visible model in cover");
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", Buffer.concat([word(width), word(height), Buffer.from([8, 6, 0, 0, 0])])),
    chunk("tEXt", Buffer.from("Software\0Scenurgy CPU Gallery cover", "ascii")),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** @param card - Trusted manual card with no pack-supplied picture or tile.
 * @returns One bounded image and its default-look receipt. Never call an
 * isolated garment provider or substitute a body, layer, seed or pose. */
async function capture(card: Card) {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/u.test(card.key)) throw Error("Invalid Gallery card key");
  const look = initialLook(registry.catalog, card);
  const model = await buildPreview(registry, card.key);
  const { triangles } = measure(model);
  if (
    card.wearable &&
    (!model.rig || !look.outfit.some((piece) => piece.provider === card.wearable?.id))
  )
    throw Error("Default wearer or requested piece missing");
  // This is picture(model,false) before OffscreenCanvas/WebP encoding.
  // The method returns an owned, tightly packed Uint8ClampedArray.
  const pixels = createThumbnail(model)(0, width, height);
  const raw = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const bytes = png(raw);
  const receipt = {
    key: card.key,
    title: card.name,
    preset: card.presets[0]?.name ?? "",
    presetValues: galleryPresetValues(card),
    image: card.key.replace("/", "--") + ".png",
    ...(card.wearable ? { body: look.key, outfit: look.outfit.map((p) => p.provider) } : {}),
    triangles,
    bytes: bytes.length,
    defaultsSha256: sha(canonicalJson(look)),
    rgbaSha256: sha(raw),
    pngSha256: sha(bytes),
  };
  return { receipt, bytes };
}

// Never count our own generated fallbacks as author-supplied evidence.
// One build at a time: retaining only the PNG avoids pinning every rig.
const missing = registry.catalog.items
  .filter((card) => card.heavy && !authoredPicture(card))
  .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
if (missing.length > 512 || registry.catalog.items.length === 0)
  throw Error("Unexpected preview inventory");
const cards = [];
export const images = new Map<string, Buffer>();
for (const card of missing) {
  const { receipt, bytes } = await capture(card).catch((cause: unknown) => {
    throw Error("Could not capture " + card.key, { cause });
  });
  if (images.has(receipt.image)) throw Error("Duplicate preview name: " + receipt.image);
  images.set(receipt.image, bytes);
  cards.push(receipt);
}
export const manifest = { format: 1, kind: "cpu-gallery-cover", width, height, cards };
