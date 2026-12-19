import { it, expect } from "vitest";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import { checkedGalleryValues, validGalleryStock } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { garagePalette, linkGarages, russiaManifest, surveyGarages } from "@scenurgy/russia-pack";
import { garageCards } from "@scenurgy/russia-pack/urban";
import { decodeGarage, garagePins, garagePlan } from "@scenurgy/russia-pack/urban/parameters";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const card = garageCards[0];
if (!card) throw Error("Missing regional garage provider");
const values = checkedGalleryValues(card, card.presets[0]?.values);

it("offers one editable card; consumes both prosperity and stable parcel variation", () => {
  expect(gallery.filter((c) => c.id === "garages")).toHaveLength(1);
  for (const bad of [
    { bays: 2.5 },
    { bays: 13 },
    { width: NaN },
    { unknown: true },
    { rust: -0.1 },
    { roof: "open" },
  ])
    expect(() => decodeGarage(bad)).toThrow();
  for (const seed of [-1, NaN, 4294967296]) expect(() => garagePins({ seed, cost: 0.2 })).toThrow();
  const stock = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const p = garagePins({ seed, cost: 0, bays: (seed % 12) + 1 });
    const { width, depth, entries } = garagePlan(p);
    expect(width).toBeLessThanOrEqual(3.9 * p.bays);
    expect(depth).toBeLessThanOrEqual(7.2);
    expect(entries).toHaveLength(p.bays);
    expect(entries.every((e) => e.pullout >= 5.5 && e.z === p.depth / 2)).toBe(true);
    expect(p).toEqual(garagePins({ seed, cost: 0, bays: p.bays }));
    expect(p.rust).toBeGreaterThan(garagePins({ seed, cost: 1, bays: p.bays }).rust);
    stock.add(p.shell + "." + p.roof);
  }
  expect(stock.size).toBeGreaterThanOrEqual(5);
});

it.each(card.presets)(
  "retains the same real hardware owners and approaches for $name",
  async ({ values: pins }) => {
    const { seed, lod, destructible, ...body } = pins;
    expect(lod).toBe("near");
    expect(destructible).toBe(false);
    const p = decodeGarage(body),
      { bounds, entries } = garagePlan(p);
    const slots = new Map<string, string>(),
      ids = new Set(russiaManifest.symbols.map((s) => String(s.id)));
    let cost = Infinity;
    for (const distance of ["near", "mid", "far"]) {
      const m = await card.build(checkedGalleryValues(card, { ...pins, lod: distance }));
      const { triangles, bytes } = measure(m);
      expect(triangles).toBeLessThan(cost);
      cost = triangles;
      expect(bytes).toBeLessThan(4 * 1024 * 1024);
      expect(m.fracture).toBeUndefined();
      expect(m.meshes.length).toBeLessThanOrEqual(15);
      for (const batch of m.meshes) {
        expect(validGalleryStock(batch) && batch.stock !== undefined).toBe(true);
        for (const [i, v] of batch.positions.entries()) {
          const k = i % 3;
          if (
            !Number.isFinite(v) ||
            v < Number(bounds.min[k]) - 0.0001 ||
            v > Number(bounds.max[k]) + 0.0001
          )
            throw Error("Stock beyond envelope " + String(v));
        }
        let covered = 0;
        for (const r of batch.surfaces ?? []) {
          if (
            !ids.has(String(r.substance)) ||
            !ids.has(String(r.partType)) ||
            covered !== r.firstIndex
          )
            throw Error("Unregistered or missing surface " + r.slot);
          covered += r.indexCount;
          if (distance === "near") slots.set(r.slot, r.part);
          else if (slots.get(r.slot) !== r.part) throw Error("Reassigned feature " + r.slot);
        }
        expect(covered).toBe(batch.indices.length);
      }
      const controls = bindMechanisms(m).mechanisms?.controls ?? [];
      expect(controls).toHaveLength(p.bays);
      for (const [i, e] of entries.entries()) {
        const key = "bay" + String(i + 1),
          control = controls.find((c) => c.path?.[0] === key);
        const hinges =
          control?.outputs.filter((o) => o.part === key + ".left" || o.part === key + ".right") ??
          [];
        expect(hinges).toHaveLength(2);
        for (const hinge of hinges) {
          if (hinge.kind !== "hinge") throw Error("Non-rotating gate");
          const sign = hinge.part.endsWith(".left") ? -1 : 1;
          expect(hinge.pivot[0]).toBeCloseTo(e.x + (sign * e.width) / 2);
          expect(hinge.pivot[2]).toBeGreaterThan(e.z);
          expect(hinge.radians * sign).toBeGreaterThan(0.8);
        }
      }
    }
    expect(surveyGarages(p, Number(seed), 1).d.shapes).toEqual(
      surveyGarages(p, Number(seed), 1, true).d.shapes,
    );
  },
  20000,
);

it("retains an actual shared boundary and loading space at extreme dimensions", () => {
  const p = decodeGarage({
    width: 2.9,
    gauge: 0.25,
    seam: 0,
    bays: 12,
    clearWidth: 4.4,
    height: 2.15,
    clearHeight: 3.1,
    slab: 0.18,
  });
  expect(() => surveyGarages(p, 1, 0, false, AbortSignal.abort())).toThrow();
  const d = surveyGarages(p, 812, 0).d;
  expect(d.shapes.filter((s) => s.type === "Foundation")).toHaveLength(1);
  expect(d.shapes.filter((s) => s.type === "ExteriorWall" && s.size[2] === p.depth)).toHaveLength(
    p.bays + 1,
  );
  for (const entry of garagePlan(p).entries) {
    const solids = d.shapes.filter(
      (s) =>
        s.options.solid &&
        s.center[1] < 2.0 &&
        s.center[1] > 0.18 &&
        Math.abs(s.center[0] - entry.x) < s.size[0] / 2 + entry.width * 0.48,
    );
    expect(solids.map((s) => s.type).sort()).toEqual(["ExteriorWall", "GarageGate", "GarageGate"]);
  }
});

it("scales relief independently of distance and retains breakable skins", async () => {
  const pins = {
    ...values,
    bays: 1,
    number: 23,
    gate: "pressed",
    rust: 0.87,
    shell: "brick",
    seam: 0,
  };
  let cost = 0;
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const dry = await card.buildGeometry(pins, { geometryQuality }),
      n = measure(dry).triangles;
    expect(n).toBeGreaterThan(cost);
    cost = n;
    const m = await card.buildGeometry({ ...pins, destructible: true }, { geometryQuality });
    expect(measure(m).triangles).toBe(n);
    expect(m.fracture?.components.filter((c) => c.fixed).map((c) => c.part)).toEqual(["base"]);
    expect(m.fracture?.components.find((c) => c.part === "bay1.left")?.coreKind).toBe("metal");
    expect(m.fracture?.components.find((c) => c.part === "bay1.leftWall")?.coreKind).toBe(
      "masonry",
    );
    if (geometryQuality !== "standard") continue;
    const session = createGalleryDamageSession(m);
    const hit = session.pick([-0.7, 1.15, 7], [0, 0, -1]);
    if (!hit) throw Error("Missing gate");
    expect(hit.part).toBe("bay1.left");
    expect(session.impact(hit, 0.25).removed).toBeGreaterThan(0);
  }
}, 20000);

it("seals a real standalone stock schedule in the shared SDK without navigation claims", async () => {
  const { namespace, version } = russiaManifest;
  const pin = { namespace, version, digest: await canonicalHash(russiaManifest) };
  await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(russiaManifest))),
  });
  const p = decodeGarage({
    bays: 3,
    roof: "shed",
    shell: "brick",
    seam: 0,
    wickets: 1,
    flues: 1,
    vents: 1,
    gate: "corrugated",
  });
  const finishes = Object.fromEntries(
    Object.entries(garagePalette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  const ids = new Set(russiaManifest.symbols.map((s) => s.id));
  for (const level of [0, 1, 2]) {
    const m = await buildGalleryProvider(
      russiaManifest,
      linkGarages,
      p,
      level,
      598,
      finishes,
      garagePlan(p).bounds,
      "assembly",
      (c) => {
        expect(c.lods).toHaveLength(3);
        expect(c.parts.every((part) => ids.has(part.type))).toBe(true);
        expect(c.slots.every((s) => ids.has(s.appearance) && ids.has(s.substance))).toBe(true);
        expect(c.supports[0]?.mode).toBe("requiresSupport");
        expect(c.attachments).toHaveLength(0);
      },
    );
    expect(measure(m).triangles).toBeGreaterThan(100);
  }
}, 30000);

it("fits open gate approaches on the narrowest detached and shortest bays", async () => {
  const p = decodeGarage({
    interior: true,
    bays: 3,
    depth: 4.4,
    width: 2.9,
    height: 2.15,
    seam: 0.45,
    gauge: 0.25,
    pull: 0.55,
    slab: 0.18,
  });
  const plan = garagePlan(p);
  const finishes = Object.fromEntries(
    Object.entries(garagePalette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  expect(plan.gateHeight).toBeCloseTo(1.9);
  for (const level of [0, 1, 2]) {
    const { entries, d } = surveyGarages(p, 41, level);
    expect(entries.map((e) => e.position)).toEqual(plan.entries.map((e) => [e.x, p.slab, e.z]));
    expect(d.shapes.some((s) => s.type === "GarageGate")).toBe(false);
    await buildGalleryProvider(
      russiaManifest,
      linkGarages,
      p,
      level,
      41,
      finishes,
      plan.bounds,
      "assembly",
      (c) => {
        expect(c.attachments).toHaveLength(3);
      },
    );
  }
});
