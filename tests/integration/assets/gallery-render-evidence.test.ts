import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { discover } from "../../../apps/client/gallery/catalog";
import {
  discoverWardrobe,
  type WardrobeModule,
} from "../../../apps/client/gallery/wardrobe-registry";
import evidence from "../../../docs/asset-gallery-review.json";

test("the native render evidence covers the installed Models catalog exactly", async () => {
  const { catalog } = await discoverWardrobe(
    discover(
      import.meta.glob<{ default: readonly GalleryBuilder[] }>("../../../asset-packs/*/gallery.ts"),
    ),
    import.meta.glob<WardrobeModule>("../../../asset-packs/*/wearables.ts"),
  );
  expect(catalog.warnings).toEqual([]);
  expect(evidence.version).toBe(1);
  const keys = evidence.cards.map(({ key }) => key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys).toEqual(catalog.items.map(({ key }) => key).sort());

  for (const { key, image, sha256 } of evidence.cards) {
    expect(image, key).toMatch(/^asset-packs\/(?:[a-z0-9._-]+\/)+[a-z0-9._-]+\.jpg$/u);
    expect(image.split("/"), key).not.toContain("..");
    const bytes = await readFile(new URL("../../../" + image, import.meta.url));
    expect(bytes.subarray(0, 3).toString("hex"), key).toBe("ffd8ff");
    expect(createHash("sha256").update(bytes).digest("hex"), key).toBe(sha256);
  }
}, 60_000);
