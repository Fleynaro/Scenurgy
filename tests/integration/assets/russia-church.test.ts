import { it, expect } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  churchPalette,
  decodeChurch,
  linkChurch,
  russiaManifest,
  surveyChurch,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { showsWindows } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "church");
if (!card) throw Error("Missing church builder");
const known = new Set(russiaManifest.symbols.map((s) => s.id));
const defaults = checkedGalleryValues(card, card.presets[0]?.values);

it("discovers one church with editable controls and rejects inaccurate assignments", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.filter((c) => c.key === "russia/church")).toHaveLength(1);
  expect(card.presets.length).toBeGreaterThanOrEqual(7);
  expect(card.geometryQuality).toBe(true);
  for (const pins of [
    { preset: 1 },
    { style: "Baroque" },
    { tiers: 2.5 },
    { wingSide: "north" },
    { height: 0 },
    { cracks: -0.1 },
    { age: NaN },
  ]) {
    expect(() => decodeChurch(pins)).toThrow();
  }
  expect(() => surveyChurch(decodeChurch({}), 124, 0, false, AbortSignal.abort())).toThrow();
});

/** Check a complete measured production surface partition, not just the
 * submitted field count. A surviving slot may not acquire another owner. */
function partition(model: GalleryModel, reference?: Map<string, string>) {
  const parts = new Map<string, string>();
  for (const mesh of model.meshes) {
    if (
      !mesh.stock ||
      !mesh.normals?.every(Number.isFinite) ||
      !mesh.positions.every(Number.isFinite)
    )
      throw Error("Invalid stock " + mesh.material);
    let first = 0;
    for (const s of mesh.surfaces ?? []) {
      if (
        s.firstIndex !== first ||
        s.indexCount <= 0 ||
        !s.partType ||
        !known.has(s.partType) ||
        !s.substance ||
        !known.has(s.substance)
      )
        throw Error("Invalid surface " + s.slot);
      if (reference && reference.get(s.slot) !== s.part) throw Error("Changed pick " + s.slot);
      parts.set(s.slot, s.part);
      first += s.indexCount;
    }
    expect(first).toBe(mesh.indices.length);
  }
  return parts;
}

it.each(card.presets)(
  "retains the structure, contacts and real picks of $name",
  async ({ values }) => {
    let previous = Infinity,
      slots: Map<string, string> | undefined;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod })),
        cost = measure(model);
      expect(cost.triangles).toBeLessThan(previous);
      previous = cost.triangles;
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
      expect(model.fracture).toBeUndefined();
      expect(model.mechanisms?.controls.some((c) => c.id === "open")).toBe(true);
      const active = partition(model, slots);
      if (!slots) slots = active;
      expect(model.meshes.some(showsWindows)).toBe(true);
    }
  },
  15000,
);

it("uses a single light-to-closeup sequence and never spends the Ultra budget at distance", async () => {
  if (!card.buildGeometry) throw Error("Missing Geometry control");
  const sizes: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const m = await card.buildGeometry(defaults, { geometryQuality });
    const n = measure(m).triangles;
    expect(n).toBeGreaterThan(sizes.at(-1) ?? 0);
    sizes.push(n);
    expect(m.facts?.Crosses).toBe(5);
    expect(
      bindMechanisms(m)
        .mechanisms?.controls.map((c) => c.id)
        .sort(),
    ).toEqual(["open", "swing", "swing", "swing", "swing"]);
  }
  const far = { ...defaults, lod: "far" };
  expect(measure(await card.buildGeometry(far, { geometryQuality: "ultra" }))).toEqual(
    measure(await card.build(far)),
  );
});

it.each([-1, 1])("fits the lateral wing on side %i without intersecting its neighbours", (sign) => {
  const p = decodeChurch({
    wingSide: sign < 0 ? "left" : "right",
    wingShift: 0.47,
    wingScale: 0.72,
    towerGap: 7,
    towerWidth: 6.5,
    terrace: 3.5,
  });
  const { bearings } = surveyChurch(p, 101, 0);
  const get = (id: string) => {
    const b = bearings.find((x) => x.id === id + ".core");
    if (!b) throw Error("Missing " + id);
    return b;
  };
  const a = get("nave"),
    w = get("chapel"),
    l = get("link"),
    t = get("west"),
    h = get("hall");
  expect(l.center[0] * sign - l.size[0] / 2).toBeCloseTo(a.size[0] / 2);
  expect(w.center[0] * sign - w.size[0] / 2).toBeCloseTo(sign * l.center[0] + l.size[0] / 2);
  expect(w.center[2]).toBe(l.center[2]);
  expect(Math.abs(l.center[2]) + l.size[2] / 2).toBeLessThan(a.size[2] / 2);
  expect(t.center[2] - t.size[2] / 2).toBeCloseTo(h.center[2] + h.size[2] / 2);
  expect(h.center[2] - h.size[2] / 2).toBeCloseTo(a.size[2] / 2);
});

it("bounds both pin extremes, mixed distress and empty openings deterministically", async () => {
  for (const end of ["min", "max"] as const) {
    const spans = Object.fromEntries(
      card.fields.filter((f) => f.kind === "range").map((f) => [f.key, f[end]]),
    );
    const v = checkedGalleryValues(card, { ...defaults, ...spans });
    const model = await card.build(v);
    expect(measure(model).triangles).toBeLessThan(250000);
    partition(model);
  }
  const p = decodeChurch({ age: 1, cracks: 1, broken: 1, tiers: 1, corners: 0, apseSpan: 0.65 });
  const a = surveyChurch(p, 0, 0),
    b = surveyChurch(p, 0, 0);
  expect(a.d.shapes.filter((x) => x.type === "PlasterCrack")).toEqual(
    b.d.shapes.filter((x) => x.type === "PlasterCrack"),
  );
  expect(a.d.shapes.some((x) => x.type === "PlasterCrack")).toBe(true);
  expect(a.d.shapes.some((x) => x.type === "WindowPane")).toBe(false);
  expect(churchPalette(p).wall).not.toEqual(churchPalette(decodeChurch({})).wall);
});

it("anchors grade and never fills vaulted spans or belfries", async () => {
  const m = await card.build({
    ...defaults,
    destructible: true,
    terrace: 3.5,
    lateralStairs: 1,
    plinth: 3.1,
    wingScale: 0.5,
  });
  const profiles = m.fracture?.components ?? [];
  expect(profiles.filter((c) => c.solid).map((c) => c.part)).toEqual(
    expect.arrayContaining([
      "nave.core",
      "link.core",
      "chapel.core",
      "nave.head.shaft",
      "nave.apse0.shell",
    ]),
  );
  expect(
    profiles.filter((c) => c.solid).some((c) => c.part.includes("arc") || c.part.includes("sat")),
  ).toBe(false);
  expect(profiles.filter((c) => c.fixed).every((c) => c.part.endsWith(".base"))).toBe(true);
  expect(profiles.some((c) => c.fixed && c.part === "nave.base")).toBe(true);
  expect(profiles.some((c) => c.breakaway && c.coreKind === "glass")).toBe(true);
  expect(profiles.some((c) => c.coreKind === "metal" && c.part.endsWith(".roof"))).toBe(true);
  expect(profiles.some((c) => c.coreKind === "wood")).toBe(true);
  expect(m.meshes.some(showsWindows)).toBe(false);
  const session = createGalleryDamageSession(m);
  expect(session.pick([0, 1, 21], [0, 0, -1], 5)).toBeUndefined();
  expect(session.pick([0, 1, 21], [0, 0, -1], 8)?.part).toBe("nave.base");
}, 20000);

it("passes from real glass to closed masonry and keeps a solid section after repeat damage", async () => {
  const sample = card.presets[2];
  if (!sample || !card.buildGeometry) throw Error("Missing chapel");
  const m = await card.buildGeometry(
    { ...sample.values, destructible: true },
    { geometryQuality: "ultra" },
  );
  const session = createGalleryDamageSession(m),
    pick = () => session.pick([8, 3.1, 0.35], [-1, 0, 0]);
  const pane = pick();
  if (!pane) throw Error("Missing pane");
  expect(pane.part).toBe("nave.north.b0.w0.pane");
  expect(session.impact(pane, 1, 0.74).removed).toBeGreaterThan(0);
  const hit = pick();
  if (!hit) throw Error("No section behind opening");
  expect(hit.part).toBe("nave.core");
  expect(hit.distance).toBeGreaterThan(pane.distance);
  expect(session.meshes[hit.mesh]?.material).toBe("fracture:freshSection");
  expect(session.impact(hit, 1, 0.74).removed).toBeGreaterThan(0);
  const deeper = pick();
  expect(deeper?.part).toBe("nave.core");
  expect(deeper?.distance).toBeGreaterThan(hit.distance);
}, 20000);

it("prepares all three production drawings with sealed contacts and no false access port", async () => {
  const p = decodeChurch({});
  const stock = Object.fromEntries(
    Object.entries(churchPalette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkChurch,
      p,
      level,
      224,
      stock,
      { min: [-100, 0, -100], max: [100, 130, 100] },
      "assembly",
      (construction) => {
        expect(construction.parts.every((c) => known.has(c.type))).toBe(true);
        expect(construction.supports[0]?.mode).toBe("requiresSupport");
        expect(construction.attachments).toHaveLength(0);
        expect(construction.colliders.some((c) => c.part === "nave.core")).toBe(true);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(500);
  }
}, 25000);

it("keeps apse sheet normals continuous without softening the nave's standing seams", async () => {
  if (!card.buildGeometry) throw Error("Missing church geometry control");
  const m = await card.buildGeometry(defaults, { geometryQuality: "ultra" });
  // Each unfolded sheet has its own vertices, so equality by index would
  // miss hard seams at the boundaries between adjacent meridians.
  const normals = new Map<string, Set<string>>();
  for (const mesh of m.meshes) {
    if (!mesh.normals) throw Error("Missing surface normals");
    for (const span of mesh.surfaces ?? []) {
      if (span.part !== "nave.apse0.roof" && span.part !== "nave.head.cap") continue;
      for (const vertex of mesh.indices.subarray(
        span.firstIndex,
        span.firstIndex + span.indexCount,
      )) {
        const i = vertex * 3;
        if (Math.abs(mesh.normals[i + 1] ?? 0) > 0.99999) continue;
        const point = span.part + ":" + mesh.positions.subarray(i, i + 3).join(",");
        const set = normals.get(point) ?? new Set<string>();
        set.add(mesh.normals.subarray(i, i + 3).join(","));
        normals.set(point, set);
      }
    }
  }
  const sheet = Array.from(normals.entries()).filter(([id]) => id.startsWith("nave.apse0.roof:"));
  expect(sheet.length).toBeGreaterThan(100);
  expect(sheet.every(([, set]) => set.size === 1)).toBe(true);
  expect(
    Array.from(normals.entries()).some(
      ([id, set]) => id.startsWith("nave.head.cap:") && set.size > 1,
    ),
  ).toBe(true);
});

it("opens the small detached belfry and both chapel entrances while keeping the connecting gallery clear", async () => {
  const p = decodeChurch({
    interior: true,
    width: 10,
    depth: 9,
    height: 5,
    towerWidth: 2.75,
    towerGap: 8,
    gallery: 0,
    wingScale: 0.4,
    wingShift: -1,
    linkRise: 0.25,
    doorWidth: 1.1,
    doorHeight: 2,
  });
  const stock = Object.fromEntries(
    Object.entries(churchPalette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  const survey = surveyChurch(p, 105, 2);
  expect(survey.entries).toHaveLength(3);
  expect(survey.bearings).toEqual([]);
  await buildGalleryProvider(
    russiaManifest,
    linkChurch,
    p,
    2,
    105,
    stock,
    { min: [-100, 0, -100], max: [100, 130, 100] },
    "assembly",
    (c) => {
      expect(c.parts.every((part) => known.has(part.type))).toBe(true);
      expect(c.attachments).toHaveLength(3);
    },
  );
  const model = await card.build({ ...defaults, interior: true, destructible: true, lod: "far" });
  expect(model.fracture).toBeDefined();
});
