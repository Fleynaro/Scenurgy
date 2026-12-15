import { createHash } from "node:crypto";
import { Ray } from "@babylonjs/core/Culling/ray.core";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseSymbol, parseLocalId } from "@scenurgy/contracts";
import {
  barcGallery,
  barcSymbols,
  buildBarcSpeeder,
  placeBarcSpeeder,
  type BarcRecipe,
} from "@scenurgy/star-wars-pack/vehicles/barc-speeder";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { measure } from "../../apps/client/gallery/catalog";

type Model = Awaited<ReturnType<typeof buildBarcSpeeder>>;
const hash = (data: Float32Array | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** @param m - Built asset. @returns Independent SDK validation of actual
 * geometry, optical owners and slots. No reliance on the card's counters. */
function validate(m: Model) {
  const digest = "a".repeat(64);
  const report = validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:barc.fixture", ""),
      digest,
      recipeVersion: 1,
      catalog: digest,
      packageDigest: digest,
      dependencyFingerprint: digest,
      construction: m.construction,
    },
    {
      recipe: digest,
      level: m.facts.LOD,
      schemaVersion: 1,
      geometry: m.meshes.map((v, i) => {
        if (!v.normals || !v.surfaces) throw Error("Incomplete BARC batch");
        return {
          id: parseLocalId("batch." + String(i), ""),
          positions: v.positions,
          indices: v.indices,
          normals: v.normals,
          mapping: { kind: "triplanar" as const, metresPerUnit: 1 },
          surfaces: v.surfaces,
        };
      }),
    },
    { maxTriangles: 36000, maxBytes: 2600000, maxRecords: 4096 },
  );
  const types = new Set(barcSymbols.map((v) => v.id));
  expect(m.construction.parts.every((p) => types.has(p.type))).toBe(true);
  expect(m.construction.slots.every((s) => types.has(s.appearance) && types.has(s.substance))).toBe(
    true,
  );
  expect(report.triangles).toEqual(m.facts.Triangles);
  const contact = m.construction.colliders[0];
  if (!contact || !("shape" in contact)) throw Error("Missing parked proxy");
  expect(contact.shape).toEqual({ kind: "mesh", digest: hash(m.contact) });
  expect(m.contact.length % 9).toBe(0);
  const projected = bindMechanisms(m);
  expect(projected.meshes.length).toBeLessThanOrEqual(24);
  expect(projected.mechanisms?.controls).toHaveLength(2);
  return { ...measure(projected), draws: projected.meshes.length };
}

/** @param m - Built model. @param scene - Test-only Babylon scene.
 * @returns A fresh retained motion player and per-part model matrix probe. */
function instance(m: Model, scene: Scene) {
  const model = bindMechanisms(m);
  const draws = model.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
  const player = createInteractionPlayer(
    model.mechanisms,
    draws,
    () => {},
    undefined,
    [],
    undefined,
    model,
  );
  const set = (id: string, v: number) => {
    const c = player.controls.find((c) => c.id === id);
    if (!c) throw Error("Missing control " + id);
    player.target(c, v);
  };
  const point = (id: string, p: Vector3) => {
    const draw = draws.find((d) => d.source.surfaces?.some((s) => s.part === id));
    if (!draw) throw Error("Missing owner " + id);
    return Vector3.TransformCoordinates(p, draw.mesh.computeWorldMatrix(true));
  };
  return { player, draws, set, point };
}

it("keeps all 32497 non-degenerate quantized faces and no rider, with a fixed hull proxy and stable targets", async () => {
  let last = Infinity,
    signature = "",
    station = "";
  for (const lod of [0, 1, 2]) {
    const m = await buildBarcSpeeder({ lod }, "hd");
    const result = validate(m);
    console.info("BARC", lod, result, m.facts);
    if (!lod) expect(result.triangles).toBe(32497);
    expect(result.triangles).toBeLessThan(last);
    last = result.triangles;
    expect(result.size[2]).toBeCloseTo(4.83, 3);
    expect(result.size[0]).toBeCloseTo(1.416, 3);
    if (!lod) {
      signature = hash(m.contact);
      station = JSON.stringify(m.station);
    }
    expect(hash(m.contact)).toBe(signature);
    expect(JSON.stringify(m.station)).toBe(station);
    const owners = new Set(m.meshes.flatMap((b) => b.surfaces?.map((s) => s.part) ?? []));
    for (const a of [
      m.station.leftFoot,
      m.station.rightFoot,
      m.station.seat,
      m.station.leftHand,
      m.station.rightHand,
    ])
      expect(owners.has(a.part)).toBe(true);
    expect(m.meshes.every((b) => !b.skin)).toBe(true);
    expect(m.construction.parts.some((x) => /pilot|rider|person/iu.test(x.id))).toBe(false);
    expect(m.construction.fracture.kind).toBe("none");
  }
});
it("keeps the vacant station, rejects bad values, validates presets and both recipe corners", async () => {
  for (const row of barcGallery.presets)
    validate(await buildBarcSpeeder(row.values as Partial<BarcRecipe>, "eco"));
  for (const bound of ["min", "max"] as const) {
    const p = Object.fromEntries(
      barcGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[bound]]] : [])),
    );
    for (const lod of [0, 1, 2]) {
      const b = await buildBarcSpeeder({ ...p, lod }, "eco", "ultra");
      validate(b);
      expect(b.facts["Empty riding stations"]).toBe(1);
    }
  }
  for (const patch of [
    { lod: 1.1 },
    { lift: 0 },
    { wear: NaN },
    { steerLimit: 89 },
    { ribs: 7.5 },
    { scale: 1, unknown: true },
  ])
    await expect(buildBarcSpeeder(patch)).rejects.toThrow();
});
it("does not change the mesh with HD or change its tile when varying tessellation", async () => {
  let last = 0;
  const maps = new Set<string>(),
    shapes = new Set<string>();
  for (const level of ["eco", "standard", "high", "ultra"] as const) {
    const m = await buildBarcSpeeder({ seed: 87 }, "eco", level);
    const result = validate(m);
    expect(result.triangles).toBeGreaterThan(last);
    last = result.triangles;
    for (const b of m.meshes) if (b.surfaceMap) maps.add(hash(b.surfaceMap.rgba));
  }
  expect(maps.size).toBe(1);
  for (const level of ["eco", "standard", "hd", "ultra"] as const) {
    const m = await buildBarcSpeeder({ seed: 87 }, level);
    shapes.add(m.meshes.map((b) => hash(b.positions)).join(":"));
    for (const b of m.meshes) if (b.surfaceMap) maps.add(hash(b.surfaceMap.rgba));
  }
  expect(shapes.size).toBe(1);
  expect(maps.size).toBe(4);
  const m = await buildBarcSpeeder({ seed: 88 }, "hd");
  for (const b of m.meshes) if (b.surfaceMap) expect(maps.has(hash(b.surfaceMap.rgba))).toBe(false);
});
it("uses real retained transforms for lift, both grips, stem and reset", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    for (const lod of [0, 1, 2]) {
      const m = await buildBarcSpeeder(
        { lod, scale: 1.23, spine: 1.07, breadth: 1.09, height: 0.93, travel: 0.24 },
        "eco",
      );
      const live = instance(m, scene),
        copy = instance(m, scene);
      try {
        const P = m.station.seat,
          G = m.station.rightHand;
        const seat = Vector3.FromArray(P.position),
          hand = Vector3.FromArray(G.position);
        expect(live.player.controls).toHaveLength(3);
        live.set("rise", 1);
        live.set("steer", 1);
        live.set("marker", 0);
        live.player.advance(5);
        const dy = new Vector3(0, 1.23 * 0.24, 0);
        expect(Vector3.Distance(live.point(P.part, seat), seat.add(dy))).toBeLessThan(1e-5);
        expect(Vector3.Distance(live.point(G.part, hand), hand.add(dy))).toBeGreaterThan(0.02);
        expect(Vector3.Distance(copy.point(G.part, hand), hand)).toBeLessThan(1e-6);
        const steered = m.mechanisms.controls.find((v) => v.id === "steer");
        if (!steered) throw Error("Missing steer");
        const hinges = new Set<string>();
        for (const op of steered.outputs) {
          if (op.kind !== "hinge") throw Error("Expected hinge");
          const pin = Vector3.FromArray(op.pivot);
          hinges.add(JSON.stringify(op.pivot));
          expect(Vector3.Distance(live.point(op.part, pin), pin.add(dy))).toBeLessThan(1e-5);
        }
        expect(hinges.size).toBe(1);
        live.player.initial();
        live.player.advance(5);
        expect(live.player.atRest()).toBe(true);
        expect(Vector3.Distance(live.point(G.part, hand), hand)).toBeLessThan(1e-6);
      } finally {
        live.player.dispose();
        copy.player.dispose();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

/** @param m - Rest surface. @param ray - Optical probe, not a physics proxy.
 * @returns Nearest visible part, including occlusion by other coatings. */
function pick(m: Model, ray: Ray) {
  let best = Infinity,
    owner = "";
  for (const b of m.meshes) {
    for (const s of b.surfaces ?? []) {
      const point = (j: number) => Vector3.FromArray(b.positions, 3 * Number(b.indices[j]));
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3) {
        const hit = ray.intersectsTriangle(point(i), point(i + 1), point(i + 2));
        if (hit && hit.distance >= 0 && hit.distance < best) {
          best = hit.distance;
          owner = s.part;
        }
      }
    }
  }
  return owner;
}
it("picks the paired bars, distinguishes the cushion and verifies the two footrests", async () => {
  for (const lod of [0, 2]) {
    const m = await buildBarcSpeeder({ lod }, "eco");
    for (const hand of [m.station.leftHand, m.station.rightHand]) {
      const origin = Vector3.FromArray(hand.position);
      origin.y += 0.45;
      expect(pick(m, new Ray(origin, Vector3.Down()))).toBe(hand.part);
    }
    const seat = Vector3.FromArray(m.station.seat.position);
    seat.y += 0.52;
    expect(pick(m, new Ray(seat, Vector3.Down()))).toMatch(/^barc\.seat\./u);
    for (const foot of [m.station.leftFoot, m.station.rightFoot]) {
      const start = Vector3.FromArray(foot.position);
      start.y -= 0.21;
      expect(pick(m, new Ray(start, Vector3.Up()))).toBe(foot.part);
    }
  }
});

it("places sockets, deck and chart in a single destination frame", async () => {
  const a = await buildBarcSpeeder({ lod: 1 }, "eco");
  const b = await placeBarcSpeeder("bay3", [11, -2, 4], Math.PI / 2, { lod: 1 }, "eco");
  expect(b.port.pose.position).toEqual([11, -2, 4]);
  const [x, y, z] = a.station.rightHand.position;
  expect(b.station.rightHand.part).toBe("bay3.bars.gripRight");
  expect(b.station.rightHand.position[0]).toBeCloseTo(11 + z, 6);
  expect(b.station.rightHand.position[1]).toBeCloseTo(y - 2, 6);
  expect(b.station.rightHand.position[2]).toBeCloseTo(4 - x, 6);
  const first = a.meshes.find((v) => v.surfaceMap)?.surfaceMap;
  const next = b.meshes.find((v) => v.surfaceMap)?.surfaceMap;
  if (!first || !next) throw Error("Enamel was lost");
  expect(hash(first.rgba)).toBe(hash(next.rgba));
  for (let i = 0; i < first.uv.length; i += 193)
    expect(next.uv[i]).toBeCloseTo(Number(first.uv[i]), 4);
  validate(b);
});
