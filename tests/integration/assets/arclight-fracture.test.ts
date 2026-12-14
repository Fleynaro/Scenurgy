import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryModel, type GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { draws, fixture, geometryDigest } from "./starship-probes";

const levels = ["near", "mid", "far"] as const;
async function inspect(lod: string, fields: GalleryValues = {}, destructible = true) {
  const card = cards.find((c) => c.id === "arclight-cruiser"),
    preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing Arclight card");
  return card.build(checkedGalleryValues(card, { ...preset.values, lod, destructible, ...fields }));
}

function digest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes)
    hash.update(mesh.part).update(mesh.material).update(mesh.positions).update(mesh.indices);
  return hash.digest("hex");
}

it("Arclight: flight-only mast ranges do not alter dry draws or the signed registry edition", async () => {
  // Hash the three original 1 km World builds with seed 1729, before
  // instrument ownership was exposed by the drawing. The registered
  // slot, mapping, position, normal and index bytes are all protected.
  const baseline = [
    "b3f89538ea78faea7bde6f86c066653ae3b0fef5bfcfb20bc1de0297f250455f",
    "bcb5af17898a2d7e7dd68149bdf16ead2f948e55f425b15899c1c734ac23c367",
    "4dd87cc12cdb5c2b352522e0e57282d362ac732b30510a6a2ba12c1c27463e91",
  ];
  const f = await fixture("arclight"),
    recipe = await f.prepare();
  for (const [i, lod] of levels.entries()) {
    const dry = await inspect(lod, {}, false),
      armed = await inspect(lod);
    expect(dry.fracture).toBeUndefined();
    expect(digest(armed)).toBe(digest(dry));
    const world = await f.build(recipe, i);
    expect(geometryDigest(world)).toBe(baseline[i]);
    const source = draws(recipe, world);
    expect(source.map((d) => [d.part, d.appearance])).toEqual(
      dry.meshes.map((m) => [m.part, m.material]),
    );
    for (const id of ["bridge.portMast", "bridge.starboardMast"]) {
      const foot = armed.fracture?.components.find((c) => c.part === id);
      expect(foot?.structure).toBe("carrier");
      expect(foot?.solid).not.toBe(true);
      expect(armed.fracture?.components.some((c) => c.breakaway && c.supports?.includes(id))).toBe(
        true,
      );
    }
  }
}, 15000);

const forms = [
  { length: 1000, beam: 100, bridgeHeight: 100, bayOpening: 80, runningLights: true },
  { length: 640, beam: 82, bridgeHeight: 115, bayOpening: 0, runningLights: false },
  { length: 1460, beam: 118, bridgeHeight: 83, bayOpening: 100, runningLights: true },
];

for (const lod of levels) {
  it.each(forms)(
    lod +
      " Arclight $length: solid tower under the inset mast feet, clear flight channel and split bow",
    async (form) => {
      const model = await inspect(lod, form),
        count = model.meshes.length;
      const s = createGalleryDamageSession(model),
        scale = form.length / 1000;
      const vertical = (y: number) => scale * (38 + ((y - 38) * form.bridgeHeight) / 100);
      const side = (dy = 0, dz = 0, sign = -1) =>
        s.pick([sign * 470 * scale, vertical(103 + dy), (-270 + dz) * scale], [-sign, 0, 0]);
      const other = side(0, 0, 1);
      const site = side();
      if (!other || site?.part !== "bridge") throw Error("Missing bridge waist");
      expect(site.point[0]).toBeLessThan(0);
      expect(other.point[0]).toBeGreaterThan(0);
      s.impact(site, 0.72, 0.34);
      // A ray ending on the opposite untouched skin would still report
      // "bridge". Require the generated section draw, on the near side.
      let sealed = 0;
      for (let i = -4; i <= 4; i++)
        for (let j = -4; j <= 4; j++) {
          const p = side(i * 0.84, j * 0.84);
          if (p?.part === "bridge" && p.mesh === count && p.point[0] < 0) sealed++;
        }
      expect(sealed).toBe(81);
      const section = s.meshes[count];
      expect(section?.flow?.some((n, k) => k % 4 === 3 && n === 5)).toBe(true);
      expect(side(0, 0, 1)?.point).toEqual(other.point);
      const repeat = side();
      if (!repeat) throw Error("Missing exposed bridge");
      s.impact(repeat, 0.275, 0.29);
      expect(side()?.mesh).toBe(count);
      expect(side()?.distance).toBeGreaterThan(repeat.distance);
      expect(side(0, 0, 1)?.point).toEqual(other.point);
      const lane = () => s.pick([0, 14 * scale, -69 * scale], [0, 0, 1]);
      const channel = lane()?.point;
      expect(channel?.[2]).toBeCloseTo(232 * scale, 3);
      const overhead = () => s.pick([0, 400 * scale, 101 * scale], [0, -1, 0]);
      const cover = overhead();
      if (!cover) throw Error("Unbounded bay");
      expect(cover.part).toBe(form.bayOpening ? "hull" : "hangar");
      s.impact(cover, 0.59, 0.52);
      expect(lane()?.point).toEqual(channel);
      expect(s.pick([0, 400 * scale, 390 * scale], [0, -1, 0])).toBeUndefined();
      expect(s.meshes).toHaveLength(count + 1);
      if (form.bayOpening) {
        expect(overhead()?.point[1]).toBeLessThan(-6.9 * scale);
        expect(s.meshes[count]?.flow?.some((n, k) => k % 4 === 3 && n === 6)).toBe(true);
      }
    },
    15000,
  );
}
