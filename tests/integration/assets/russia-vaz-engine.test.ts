import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";

const card = gallery.find((c) => c.id === "vaz-2105");
if (!card?.buildGeometry) throw Error("Missing VAZ provider");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);

/** @param model - Projected gallery mesh. @returns Indexed bounds in car metres.
 * Ignore unused vertices and traverse material runs: a single metal draw
 * can contain the bonnet, cylinder head and body-mounted fittings. */
function inventory(model: GalleryModel) {
  const parts = new Map<string, { min: number[]; max: number[]; triangles: number }>();
  let triangles = 0;
  for (const m of model.meshes) {
    triangles += m.indices.length / 3;
    for (const s of m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }]) {
      if (!s.part || !(s.part === "bonnet" || s.part.startsWith("engineBay."))) continue;
      const part = parts.get(s.part) ?? {
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
        triangles: 0,
      };
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const v = m.indices[i];
        if (v === undefined) throw Error("Missing vertex");
        for (let k = 0; k < 3; k++) {
          const p = m.positions[3 * v + k];
          if (p === undefined || !Number.isFinite(p)) throw Error("Invalid engine coordinate");
          part.min[k] = Math.min(part.min[k] ?? Infinity, p);
          part.max[k] = Math.max(part.max[k] ?? -Infinity, p);
        }
      }
      part.triangles += s.indexCount / 3;
      parts.set(s.part, part);
    }
  }
  function part(id: string) {
    const item = parts.get(id);
    if (!item) throw Error("Missing " + id);
    return item;
  }
  return { parts, triangles, part };
}

it.each([
  { bodyStyle: "sedan", ride: -55, diameter: 615, intake: "round", strutBrace: true },
  { bodyStyle: "wagon", ride: 40, diameter: 565, intake: "box", strutBrace: false },
  { bodyStyle: "wagon", ride: 0, diameter: 590, intake: "sport", strutBrace: true },
])(
  "retains a clear bonnet and body-fixed service hardware: $bodyStyle/$intake",
  async (settings) => {
    const model = await build({ ...stock, ...settings }, { geometryQuality: "ultra" });
    const { parts, triangles, part } = inventory(model);
    expect(triangles).toBeLessThanOrEqual(89000);
    expect([...parts.keys()]).toEqual(
      expect.arrayContaining([
        "engineBay.engine.alternator",
        "engineBay.engine.belt",
        "engineBay.servo.master",
        "engineBay.ignition.coil",
        "engineBay.battery.terminals",
        "engineBay.washer",
        "engineBay.radiator.cap",
        "engineBay.radiator.return",
        "engineBay.engine.breather",
        "engineBay.fuses",
      ]),
    );
    expect(parts.has("engineBay.intake.lid")).toBe(settings.intake !== "box");
    expect(parts.has("engineBay.brace")).toBe(settings.strutBrace);
    // Even the lowest point of the closed shell is above the bay. Ignore the
    // stationary hinge mounts: they intentionally touch the moving panel.
    const roof = part("bonnet").min[1] ?? 0;
    for (const [id, b] of parts)
      if (id.startsWith("engineBay.") && !id.startsWith("engineBay.hinge"))
        expect(roof - (b.max[1] ?? Infinity), id).toBeGreaterThan(0.004);
    const hood = model.mechanisms?.controls.find((c) => c.id === "hood");
    expect(hood?.outputs.some((o) => o.part.startsWith("engineBay"))).toBe(false);
    if (settings.strutBrace) {
      const brace = part("engineBay.brace");
      // Both tower plates intersect fixed mounts, not a free-floating bar.
      for (const side of ["left", "right"]) {
        const mount = part("engineBay." + side + "Turret");
        for (const k of [0, 1, 2]) {
          expect(brace.min[k]).toBeLessThan(mount.max[k] ?? 0);
          expect(brace.max[k]).toBeGreaterThan(mount.min[k] ?? 0);
        }
      }
    }
  },
  12000,
);

it("drops fine stock with distance, without adding a brace to the factory car", async () => {
  const near = inventory(await build(stock, { geometryQuality: "high" }));
  const eco = inventory(await build(stock, { geometryQuality: "eco" }));
  const mid = inventory(await build({ ...stock, lod: "mid" }, { geometryQuality: "ultra" }));
  const far = inventory(await build({ ...stock, lod: "far" }, { geometryQuality: "ultra" }));
  expect(near.parts.has("engineBay.brace")).toBe(false);
  expect(near.part("engineBay.battery.terminals").triangles).toBeGreaterThan(
    eco.part("engineBay.battery.terminals").triangles,
  );
  expect(mid.parts.has("engineBay.battery.terminals")).toBe(false);
  expect(mid.parts.has("engineBay.servo")).toBe(true);
  expect(far.parts.has("engineBay.servo")).toBe(false);
  expect(far.parts.has("engineBay.engine")).toBe(true);
  expect(mid.triangles).toBeLessThanOrEqual(30000);
  expect(far.triangles).toBeLessThanOrEqual(12000);
}, 15000);
