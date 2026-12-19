import type { GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { exteriorProviders } from "@scenurgy/generation-pack/providers";
import { fixtures, streetscape } from "@scenurgy/streetscape-pack";
import { russianStreets, type RussianStreetContext } from "@scenurgy/streetscape-pack/russian";
import cards from "@scenurgy/streetscape-pack/gallery";
import { expect, it } from "vitest";

const modern: RussianStreetContext = {
  region: "russia",
  era: "modern",
  districtId: "Severny",
  seed: 2501,
  role: "arterial",
};
const lods = ["near", "mid", "far"] as const;
function card(id: string) {
  const value = cards.find((c) => c.id === id);
  if (!value || !value.presets[0]) throw Error("Missing street card");
  return value;
}
async function mesh(id: string, edits: GalleryValues, lod: (typeof lods)[number]) {
  const c = card(id);
  return (await c.build({ ...c.presets[0]?.values, ...edits, lod })).meshes;
}
function part(meshes: readonly GalleryMesh[], name: string) {
  const suffix = "." + name;
  for (const m of meshes) {
    // A single-slot SDK draw already has one exact, top-level owner;
    // only a material batch with multiple owners carries a partition.
    const range = m.surfaces
      ? m.surfaces.find((p) => p.part.endsWith(suffix))
      : m.part.endsWith(suffix) && { firstIndex: 0, indexCount: m.indices.length };
    if (!range) continue;
    const x: number[] = [],
      y: number[] = [],
      z: number[] = [];
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
      const k = Number(m.indices[i]) * 3;
      x.push(Number(m.positions[k]));
      y.push(Number(m.positions[k + 1]));
      z.push(Number(m.positions[k + 2]));
    }
    return { x, y, z, m };
  }
  throw Error("Missing fixture detail " + name);
}
const span = (v: readonly number[]) => Math.max(...v) - Math.min(...v);
const middle = (v: readonly number[]) => (Math.max(...v) + Math.min(...v)) / 2;

it("sets style by stable district while preserving country, historical, explicit and semantic choices", () => {
  const request = { classId: "traffic-sign", params: { symbol: "crosswalk", size: 0.68 } };
  const { region: _knownRegion, ...unspecified } = modern;
  for (const place of [
    { ...modern, region: "usa" },
    unspecified,
    { ...modern, era: "medieval" },
  ])
    expect(russianStreets(place, request)).toBe(request);
  const unknown = { classId: "bench" };
  expect(russianStreets(modern, unknown)).toBe(unknown);
  const a = russianStreets(modern, request);
  const b = russianStreets(modern, {
    ...request,
    params: { ...request.params, crossingMirror: true, crossingBack: "plain" },
  });
  expect(a.params).toMatchObject({
    symbol: "crosswalk",
    size: 0.68,
    crossingBack: "fluorescent",
    crossingMirror: false,
  });
  expect(b.params).toMatchObject({
    symbol: "crosswalk",
    size: 0.68,
    crossingBack: "plain",
    crossingMirror: true,
  });
  const unframed = russianStreets(modern, {
    classId: "traffic-sign",
    params: { symbol: "crosswalk", conspicuous: false },
  });
  expect(unframed.params?.crossingBack).toBe("plain");
  expect(a.params?.metal).toEqual(b.params?.metal);
  expect(russianStreets(modern, request)).toEqual(a);
  const variants = new Set(
    Array.from(
      { length: 20 },
      (_, i) =>
        russianStreets({ ...modern, districtId: "D" + String(i) }, { classId: "street-light" })
          .params?.metal,
    ),
  );
  expect(variants.size).toBe(2);
  expect(
    russianStreets(modern, {
      classId: "traffic-signal",
      params: { phase: "off", direction: "left" },
    }).params,
  ).toMatchObject({ phase: "off", direction: "left" });
});

it("maps mirrored crossing faces, double priority lines and an optional regulation disc to actual stock at all tiers", async () => {
  const base =
    russianStreets(modern, { classId: "traffic-sign", params: { symbol: "crosswalk" } }).params ??
    {};
  for (const lod of lods) {
    const left = await mesh("traffic-sign", base, lod);
    const right = await mesh("traffic-sign", { ...base, crossingMirror: true }, lod);
    const board = part(left, "safety-backing");
    const blue = part(left, "field");
    expect(span(board.y)).toBeGreaterThan(span(board.x) * 1.12);
    expect(span(blue.x)).toBeCloseTo(span(blue.y), 6);
    expect(span(board.x)).toBeLessThan(0.8);
    expect(board.m.emission ?? 0).toBe(0);
    expect(Math.max(...board.z)).toBeLessThan(Math.max(...blue.z));
    expect(Math.max(...blue.z)).toBeLessThan(Math.max(...part(left, "head").z));
    expect(middle(part(left, "head").x)).toBeCloseTo(-middle(part(right, "head").x), 6);
    expect(part(left, "upright").x).toEqual(part(right, "upright").x);
    const diamond = await mesh(
      "traffic-sign",
      russianStreets(modern, { classId: "traffic-sign", params: { symbol: "priority" } }).params ??
        {},
      lod,
    );
    expect(part(diamond, "inner-line").m.material).not.toBe(part(diamond, "centre").m.material);
    expect(span(part(diamond, "centre").x)).toBeLessThan(span(part(diamond, "inner-line").x));
    const disc = await mesh("traffic-sign", { symbol: "no-overtaking" }, lod);
    expect(part(disc, "car.0.body").m.material).not.toBe(part(disc, "car.1.body").m.material);
  }
}, 25000);

it("keeps the original generic crossing byte-identical with the retained v1.6.0 provider", async () => {
  const old = streetscape.retained.find((x) => x.manifest.version === "1.6.0");
  const live = fixtures.find((x) => x.id === "traffic-sign");
  if (!old || !live) throw Error("Missing edition or current sign");
  const current = live.mechanical.parse({});
  if (!("crossingBack" in current && "crossingMirror" in current && "priorityKeyline" in current))
    throw Error("The current sign does not expose crossing controls");
  const {
    crossingBack: _back,
    crossingMirror: _mirror,
    priorityKeyline: _line,
    ...generic
  } = current;
  const palette = live.native.buildNative({}, 1).palette;
  expect([_back, _mirror, _line]).toEqual(["legacy", false, false]);
  for (const [i, lod] of lods.entries()) {
    const body = await buildGalleryProvider(
      old.manifest,
      (pin) => {
        const builder = old.link(pin).find((p) => p.id === "streetscape:make.traffic-sign");
        if (!builder) throw Error("Old sign disappeared");
        return builder;
      },
      generic,
      i as 0 | 1 | 2,
      0,
      palette,
      { min: [-48, -48, -48], max: [48, 48, 48] },
      "standard",
    );
    expect(body.meshes).toEqual(await mesh("traffic-sign", {}, lod));
  }
}, 25000);

it("fits the localized sign and signal through their existing public providers and keeps a single utility lamp", async () => {
  for (const classId of ["traffic-sign", "traffic-signal"]) {
    const provider = exteriorProviders.find((p) => p.id === "streetscape." + classId);
    if (!provider) throw Error("Missing " + classId);
    const style = russianStreets(modern, {
      classId,
      params:
        classId === "traffic-sign" ? { symbol: "yield" } : { phase: "red-amber", direction: "all" },
    });
    const mounted = await provider.build({
      id: "survey",
      classId,
      params: style.params ?? {},
      lod: 1,
      seed: 812,
      maxWidth: 0.8,
      maxDepth: 0.7,
    });
    if (!mounted.asset) throw Error(mounted.issue.message);
    expect(mounted.asset.min.y).toBeCloseTo(0, 5);
    expect(mounted.asset.frontYaw).toBe(0);
    expect(mounted.asset.contact?.kind).toBe("breakaway");
  }
  const place = { ...modern, armSide: "negative-x" } as const;
  const c = card("street-light");
  const staged = await c.build({
    ...c.presets[0]?.values,
    ...russianStreets(place, { classId: c.id }).params,
    lod: "mid",
  });
  expect(staged.stage?.lights).toHaveLength(1);
  expect(staged.stage?.lights?.[0]?.at[0]).toBeLessThan(-1);
}, 25000);
