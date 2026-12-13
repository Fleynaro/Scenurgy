import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { assert, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { ModelCard } from "../../apps/client/gallery/Thumbnail";
import { PreviewDialog, PreviewImage } from "../../apps/client/gallery/PreviewDialog";
import { discover } from "../../apps/client/gallery/catalog";
import type { Output } from "../../apps/client/gallery/jobs";
import {
  mayOrbit,
  orbitPosition,
  packagedPicture,
  pointerAngle,
  readPreviewImage,
  type PreviewImages,
  type PreviewJob,
} from "../../apps/client/gallery/preview-picture";

const packs = import.meta.glob<{ default: readonly GalleryBuilder[] }>([
  "../../asset-packs/animals/gallery.ts",
  "../../asset-packs/buildings/gallery.ts",
  "../../asset-packs/levels/gallery.ts",
  "../../asset-packs/nature/gallery.ts",
  "../../asset-packs/settlement/gallery.ts",
]);

function source() {
  const release = vi.fn();
  const port = {
    readImage: vi.fn<PreviewImages["readImage"]>(() => undefined),
    request: vi.fn<PreviewImages["request"]>(() => release),
  } satisfies PreviewImages;
  return { port, release };
}

it("renders true package pictures, a sibling enlarge action and a separate manual choice", async () => {
  const { catalog } = await discover(packs);
  const { port } = source();
  for (const key of [
    "animals/dog",
    "buildings/houses",
    "nature/vegetation-scatter",
    "levels/corridor",
    "settlement/site-surface",
  ]) {
    const item = catalog.items.find((card) => card.key === key);
    assert(item?.heavy, key);
    const poster = packagedPicture(structuredClone(item));
    const html = renderToStaticMarkup(
      createElement(ModelCard, {
        item,
        session: port,
        favorite: false,
        toggle: () => {},
        remember: () => {},
      }),
    );
    const [editor, actions] = html.split("</a>", 2);
    expect(editor).toContain("/models.html?model=" + encodeURIComponent(key));
    expect(editor).not.toContain("Enlarge preview");
    expect(actions).toContain("Enlarge preview for " + item.name);
    expect(actions).toContain('aria-haspopup="dialog"');
    expect(actions).toContain("Generate preview for " + item.name);
    expect(actions).not.toContain("href=");
    expect(html).not.toContain("preview-frames");
    if (key === "settlement/site-surface") {
      assert(poster?.cpuDefault);
      expect(poster.url).toContain("settlement--site-surface.png");
      const pixels = readFileSync(
        new URL(
          "../../apps/client/gallery/default-previews/settlement--site-surface.png",
          import.meta.url,
        ),
      );
      expect(pixels.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(editor).toContain('data-preview-source="bundled"');
      expect(editor).toContain('loading="lazy"');
    } else {
      assert(poster);
      const bytes = readFileSync(new URL(poster.url));
      expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
      expect(editor).toContain('data-preview-source="bundled"');
      expect(editor).toContain('loading="lazy"');
      expect(editor).toContain(poster.url);
      if (key === "buildings/houses") expect(poster.tile?.columns).toBeGreaterThan(1);
      else if (key === "levels/corridor") expect(poster.tile?.index).toBe(3);
      else expect(poster.tile).toBeUndefined();
    }
  }
  expect(port.request).not.toHaveBeenCalled();
});

it("never queues a cold image on a passive lookup and labels unavailable enlargement honestly", async () => {
  const { catalog } = await discover(packs);
  const item = catalog.items.find(({ key }) => key === "settlement/site-surface");
  assert(item);
  const { port, release } = source();
  const job = { kind: "cover", key: item.key } satisfies PreviewJob;
  const receive = vi.fn<(result: Output) => void>();
  readPreviewImage(port, job, false, receive)();
  expect(port.request).not.toHaveBeenCalled();
  expect(receive).not.toHaveBeenCalled();
  const blob = new Blob(["prior"]);
  port.readImage.mockReturnValueOnce(blob);
  readPreviewImage(port, job, false, receive)();
  expect(receive).toHaveBeenCalledOnce();
  expect(receive).toHaveBeenCalledWith({ kind: "cover", image: blob });
  expect(port.request).not.toHaveBeenCalled();

  // A real explicit retry still uses the same serialized queue and gets
  // truthful cancellation; don't manufacture a mock image on a miss.
  readPreviewImage(port, job, true, receive)();
  expect(port.request).toHaveBeenCalledOnce();
  expect(port.request).toHaveBeenCalledWith(job, receive);
  expect(release).toHaveBeenCalledOnce();
  port.request.mockClear();
  const modal = renderToStaticMarkup(
    createElement(PreviewDialog, {
      item,
      image: undefined,
      generated: false,
      source: port,
      onClose: () => {},
      onImageError: () => {},
    }),
  );
  expect(modal).toContain("<dialog");
  expect(modal).toContain("Close preview");
  expect(modal).toContain("No preview image available");
  expect(modal).not.toContain("Enable turntable");
  expect(modal).not.toContain("href=");
  expect(port.request).not.toHaveBeenCalled();
});

it("crops only the first preset and offers azimuth only for a generated cheap cover", () => {
  const picture = packagedPicture({
    presets: makePresets(7),
    presetSheet: { url: "/assets/render.jpg", columns: 3, aspect: 4 / 3 },
  });
  assert(picture);
  expect(picture.tile).toEqual({ columns: 3, rows: 3, index: 0, aspect: 4 / 3 });
  const html = renderToStaticMarkup(createElement(PreviewImage, { image: picture, alt: "test" }));
  expect(html).toContain('class="preview-tile"');
  expect(html).toContain("width:300%;height:300%;left:0%;top:0%");
  const nonDefault = packagedPicture({
    presets: makePresets(1),
    previewImage: {
      url: "/assets/levels.jpg",
      tile: { columns: 2, rows: 2, index: 3, aspect: 1.6 },
    },
  });
  assert(nonDefault);
  expect(
    renderToStaticMarkup(createElement(PreviewImage, { image: nonDefault, alt: "corner" })),
  ).toContain("width:200%;height:200%;left:-100%;top:-100%");

  expect(
    packagedPicture({
      presets: makePresets(1),
      presetSheet: { url: "", columns: 3, aspect: 1 },
    }),
  ).toBeUndefined();
  expect(mayOrbit(false, true)).toBe(true);
  expect(mayOrbit(false, false)).toBe(false);
  expect(mayOrbit(true, true)).toBe(false);
  expect(pointerAngle(-12, 430, "mouse", false)).toBe(0);
  expect(pointerAngle(215, 430, "mouse", false)).toBe(12);
  expect(pointerAngle(900, 430, "mouse", false)).toBe(23);
  expect(pointerAngle(100, 430, "mouse", true)).toBeUndefined();
  expect(pointerAngle(215, 430, "touch", false)).toBeUndefined();
  expect(pointerAngle(215, Infinity, "mouse", false)).toBeUndefined();
  expect(orbitPosition(23)).toBe("100% 100%");
});

function makePresets(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    name: String(i),
    description: "A view",
    values: {},
  }));
}
