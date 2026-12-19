import { expect, it } from "vitest";
import { exteriorProviders } from "@scenurgy/generation-pack/providers";
import { type GalleryValues } from "@scenurgy/asset-sdk";
import { fixtures, streetscapeManifest } from "@scenurgy/streetscape-pack";
import depot from "../../../asset-packs/streetscape/tram-depot";

const variants = [
  {
    campus: true,
    serviceSide: 1,
    serviceSpan: 32,
    gateStation: -10.5,
    fenceStock: "steel",
    servicePitch: 0.24,
  },
  {
    campus: true,
    serviceSide: -1,
    serviceSpan: 40,
    gateStation: -13,
    fenceStock: "precast",
    servicePitch: 0.12,
  },
] as const;
const pinned = { width: 26, depth: 34, foundation: 0.13 };
const gateHalf = 3.8;

it.each(variants)("builds working clearances on the service side $serviceSide", async (params) => {
  const values = { ...pinned, ...params },
    s = params.serviceSide,
    edge = 13 + params.serviceSpan,
    gate = params.gateStation;
  const provider = exteriorProviders.find((p) => p.id === "streetscape.tram-depot")!;
  const native = depot.native.buildNative(values, 1);
  const c = native.construction;
  const find = (n: string) => c.attachments.find((d) => d.id === "mount." + n)?.pose.position;
  expect(find("campus.road")).toEqual([s * edge, 0, gate]);
  expect(find("arrival.left")).toEqual([-1.54, 0.033, -17]);
  expect(find("arrival.right")).toEqual([1.54, 0.033, -17]);
  expect(find("wire.left")).toEqual([-1.54, 5.0975, -17]);
  expect(find("campus.loading.workshop")?.[2]).toBeGreaterThan(gate + gateHalf);
  expect(find("campus.loading.warehouse")?.[2]).toBeGreaterThan(gate + gateHalf);
  expect(c.bounds.min[2]).toBeCloseTo(-17, 7);
  expect(c.bounds.max[2]).toBeCloseTo(17, 7);
  expect(c.bounds.min[0]).toBe(s === -1 ? -edge : -13);
  expect(c.bounds.max[0]).toBe(s === 1 ? edge : 13);

  // Swept mouth and paired rails. These collision checks do not substitute a
  // broad AABB for exact passage through the addressable structural pieces.
  const parts = new Map(c.parts.map((p) => [p.id, p]));
  const footprints = c.colliders.map((hit) => {
    const centre = parts.get(hit.part)!.pose.position;
    if (hit.response === "none" || hit.shape.kind !== "box")
      throw Error("Unexpected depot collider");
    const [u, y, z] = centre,
      [a, b, d] = hit.shape.size;
    return {
      part: hit.part,
      x0: s * u - a / 2,
      x1: s * u + a / 2,
      y0: y - b / 2,
      y1: y + b / 2,
      z0: z - d / 2,
      z1: z + d / 2,
    };
  });
  const obstacle = (p: (typeof footprints)[number]) => p.y1 > 0.055 && p.y0 < 4.7;
  const lane = footprints.find((p) => p.part === "campus.paving.floor.lane")!;
  const threshold = footprints.find((p) => p.part === "campus.paving.floor.threshold")!;
  expect(threshold.x0).toBeCloseTo(lane.x1, 8);
  expect(threshold.x1).toBeCloseTo(edge, 8);
  expect(lane.y1).toBeCloseTo(0.018, 8);
  expect(
    footprints.filter(
      (p) =>
        obstacle(p) && p.x1 > 15 && p.z0 < gate + gateHalf - 1e-7 && p.z1 > gate - gateHalf + 1e-7,
    ),
  ).toEqual([]);
  expect(
    footprints.filter(
      (p) =>
        obstacle(p) &&
        p.part.startsWith("campus.fence") &&
        p.z0 < -16.7 &&
        p.x0 < 3.05 &&
        p.x1 > -3.05,
    ),
  ).toEqual([]);
  for (const id of ["workshop", "warehouse"]) {
    const p = footprints.find((item) => item.part === "campus.paving.floor.loading." + id)!;
    expect(p.z0).toBeCloseTo(lane.z1, 8);
    expect(p.y1).toBeCloseTo(lane.y1, 8);
  }

  const counts: number[] = [];
  for (const lod of [0, 1, 2] as const) {
    // The generation adapter and Models use the same registered builder.
    const build = await provider.build({
      id: "tram-campus-floor",
      classId: "tram-depot",
      params: values,
      seed: 91,
      lod,
    });
    if (build.issue) throw Error(build.issue.message);
    const { meshes } = build.asset;
    const ids = new Set(meshes.flatMap((m) => m.surfaces?.map((q) => q.part) ?? []));
    for (const key of [
      "campus.paving.floor.lane",
      "campus.workshop.roof.pitch.-1",
      "campus.warehouse.roof.deck",
    ])
      expect(ids.has(key)).toBe(true);
    expect(ids.has("campus.workshop.rib.shutter.1")).toBe(lod === 0);
    const moulds = [...ids].filter(id => id.includes(".relief.") && id.startsWith("campus.fence."));
    expect(moulds.length > 0).toBe(params.fenceStock === "precast" && lod < 2);
    expect(moulds.some(id => id.includes(".crest"))).toBe(params.fenceStock === "precast" && lod === 0);
    expect(ids.has("campus.fence.post.road.first")).toBe(true);
    expect(ids.has("campus.fence.post.rail.first")).toBe(true);
    const gateEdge = new Set<number>();
    for (const mesh of meshes)
      for (let i = 0; i < mesh.positions.length; i += 3)
        if (
          Math.abs(mesh.positions[i]! - s * edge) < 1e-6 &&
          Math.abs(mesh.positions[i + 1]!) < 1e-6
        )
          gateEdge.add(Math.round(mesh.positions[i + 2]! * 1000));
    expect(Math.min(...gateEdge)).toBeLessThan((gate - 3.2) * 1000 + 1e-6);
    expect(Math.max(...gateEdge)).toBeGreaterThan((gate + 3.2) * 1000 - 1e-6);
    counts.push(meshes.reduce((n, m) => n + m.indices.length / 3, 0));
  }
  expect(counts[0]!).toBeLessThan(50000);
  expect(counts[1]!).toBeLessThan(counts[0]!);
  expect(counts[2]!).toBeLessThan(counts[1]!);
});

it("keeps historical dimensions, variants and empty extension defaults", async () => {
  const original = depot.native.buildNative(pinned, 1);
  const disabled = depot.native.buildNative({ ...pinned, ...variants[1], campus: false }, 1);
  expect(disabled).toMatchObject({
    construction: original.construction,
    geometry: original.geometry,
  });
  const publicCard = fixtures.find((f) => f.id === "tram-depot")!.card(streetscapeManifest);
  expect(publicCard.presets.map((p) => p.name)).toEqual([
    "Works hall",
    "Terminus",
    "Power house",
    "Grand maintenance",
  ]);
  const values = publicCard.presets[0]!.values;
  const oldSettings: GalleryValues = Object.fromEntries(
    Object.entries(values).filter(
      ([key]) =>
        ![
          "campus",
          "serviceSide",
          "serviceSpan",
          "gateStation",
          "fenceStock",
          "servicePitch",
          "laydownFill",
          "panelRelief",
        ].includes(key),
    ),
  );
  expect((await publicCard.build(values)).meshes).toEqual(
    (await publicCard.build(oldSettings)).meshes,
  );
});

it.each([
  {
    width: 18,
    depth: 22,
    serviceSide: 1,
    serviceSpan: 25,
    gateStation: -13,
    fenceStock: "precast",
    servicePitch: 0.08,
  },
  {
    width: 44,
    depth: 76,
    serviceSide: -1,
    serviceSpan: 40,
    gateStation: -8,
    fenceStock: "steel",
    servicePitch: 0.32,
  },
  {
    width: 44,
    depth: 76,
    serviceSide: 1,
    serviceSpan: 40,
    gateStation: -13,
    fenceStock: "precast",
    servicePitch: 0.32,
  },
] as const)("admits shop and fence dimensions at the $width by $depth bounds", async (params) => {
  const values = {
    ...params,
    campus: true,
    foundation: 0.2,
    ribs: 8,
    sheds: 4,
    clearance: 7,
    glazing: 2.4,
    pitch: 0.36,
  };
  const n = depot.native.buildNative(values, 1).construction;
  expect(n.bounds.min[2]).toBeCloseTo(-params.depth / 2, 8);
  expect(n.bounds.max[2]).toBeCloseTo(params.depth / 2, 8);
  expect(n.lods[0]!.maxTriangles).toBeLessThan(50000);
  const road = n.attachments.find((d) => d.id === "mount.campus.road")!.pose.position;
  expect(road[0]).toBe(params.serviceSide * (params.width / 2 + params.serviceSpan));
  expect(road[1]).toBe(0);
  expect(road[2]).toBeCloseTo(Math.max(params.gateStation, -params.depth / 2 + 3.998), 7);
  const c = depot.card(streetscapeManifest);
  const model = await c.build({ ...c.presets[0]!.values, ...values, lod: "near" });
  expect(
    model.meshes.some((mesh) =>
      mesh.surfaces?.some((surface) => surface.part === "campus.paving.floor.threshold"),
    ),
  ).toBe(true);
});

it("fits outdoor stock to usable frontage, leaves pedestrian and driving clearance, and omits unsupported stock", () => {
  const fittings = (
    serviceSide: number,
    laydownFill: number,
    gateStation = -10.5,
    serviceSpan = 40,
  ) => {
    const { construction } = depot.native.buildNative(
      { ...pinned, campus: true, serviceSide, serviceSpan, laydownFill, gateStation },
      1,
    );
    const parts = new Map(construction.parts.map((p) => [p.id, p]));
    return construction.colliders
      .filter((c) => c.part.startsWith("campus.laydown."))
      .map((c) => {
        if (!("shape" in c) || c.shape.kind !== "box") throw Error("Unexpected laydown collider");
        const [x, , z] = parts.get(c.part)!.pose.position,
          [w, , d] = c.shape.size;
        return {
          id: c.part,
          u0: serviceSide * x - w / 2,
          u1: serviceSide * x + w / 2,
          z0: z - d / 2,
          z1: z + d / 2,
        };
      });
  };
  const full = fittings(1, 1);
  expect(full.filter((p) => p.id.startsWith("campus.laydown.base."))).toHaveLength(3);
  expect(full.some((p) => p.id.includes(".foot."))).toBe(true);
  expect(full.some((p) => p.id.includes(".tie."))).toBe(true);
  for (const p of full) {
    expect(p.u0).toBeGreaterThan(15.5);
    expect(p.u1).toBeLessThan(47.5);
    expect(p.z0).toBeGreaterThan(-16.5);
    expect(p.z1).toBeLessThan(-10.5 - 3.8 - 0.85);
  }
  expect(fittings(-1, 1)).toEqual(full);
  expect(fittings(1, 0)).toEqual([]);
  expect(fittings(1, 1, -13)).toEqual([]);
  const small = fittings(-1, 0.27, -10.5, 25);
  expect(small.some((p) => p.id.includes(".tie."))).toBe(true);
  expect(small.some((p) => p.id.includes(".foot."))).toBe(false);
});
