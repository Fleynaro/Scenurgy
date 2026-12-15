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
  ig227Gallery,
  ig227Symbols,
  buildIg227,
  type ig227Defaults,
  decodeIg227,
} from "@scenurgy/star-wars-pack/vehicles/ig-227";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { measure } from "../../apps/client/gallery/catalog";

type Model = Awaited<ReturnType<typeof buildIg227>>;
const hash = (data: Float32Array | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** @param m - Built asset. @returns Independent SDK validation of actual
 * geometry, optical owners and slots. No reliance on the card's counters. */
function validate(m: Model) {
  const digest = "a".repeat(64);
  const report = validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:ig227.fixture", ""),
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
        if (!v.normals || !v.surfaces) throw Error("Incomplete IG-227 batch");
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
  const types = new Set(ig227Symbols.map((v) => v.id));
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
  expect(projected.meshes.length).toBeLessThanOrEqual(38);
  expect(projected.mechanisms?.controls).toHaveLength(4);
  return { ...measure(projected), draws: projected.meshes.length };
}

it("validates three visible LODs, carrier optics, independent deck proxy and no central disc", async () => {
  let last = Infinity,
    signature = "";
  for (const lod of [0, 1, 2]) {
    const a = await buildIg227({ lod }, "hd", "ultra"),
      result = validate(a);
    console.info("IG-227", lod, result, a.facts);
    expect(result.triangles).toBeLessThan(last);
    last = result.triangles;
    if (!signature) signature = hash(a.contact);
    expect(hash(a.contact)).toEqual(signature);
    for (const bank of [a.contact, ...a.meshes.map((m) => m.positions)]) {
      for (let i = 0; i < bank.length; i += 3) {
        const x = Number(bank[i]),
          y = Number(bank[i + 1]),
          z = Number(bank[i + 2]);
        // Upper half of the hoop must remain genuinely open.
        if (Math.abs(x) > 2.44 && y > 3.4 && Math.hypot(y - 3.4, z) < 2.73)
          throw Error("Blocked ring");
      }
    }
    expect(result.size[1]).toBeCloseTo(6.8, 4);
  }
});
it("rejects invalid tuning instead of allowing a steer-through-shell pose", async () => {
  for (const p of [
    { steer: 12.5 },
    { steer: 0 },
    { depth: NaN },
    { sectors: 15 },
    { lod: 1.25 },
    { ribs: 6 },
    { unknown: true, scale: 1 },
  ]) {
    await expect(buildIg227(p)).rejects.toThrow();
  }
});
it("bounds all edited presets plus the independent high and low corners", async () => {
  for (const { values } of ig227Gallery.presets) validate(await ig227Gallery.build(values));
  for (const k of ["min", "max"] as const) {
    const p = Object.fromEntries(
      ig227Gallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[k]]] : [])),
    );
    for (const lod of [0, 1, 2]) validate(await buildIg227({ ...p, lod }, "eco", "ultra"));
  }
});
it("keeps the rolled plate stock deterministic and independent of inspection tiers", async () => {
  let previous = 0;
  const maps = new Set<string>(),
    shapes = new Set<string>();
  for (const geometry of ["eco", "standard", "high", "ultra"] as const) {
    const a = await buildIg227({ seed: 311 }, "eco", geometry);
    expect(a.facts.Triangles).toBeGreaterThan(previous);
    previous = a.facts.Triangles;
  }
  for (const q of ["eco", "standard", "hd", "ultra"] as const) {
    const m = await buildIg227({ seed: 311 }, q);
    const tiles = new Set(m.meshes.flatMap((v) => (v.surfaceMap ? [v.surfaceMap.rgba] : [])));
    expect(tiles.size).toBe(1);
    for (const tile of tiles) maps.add(hash(tile));
    shapes.add(m.meshes.map((v) => hash(v.positions)).join(":"));
  }
  expect(maps.size).toBe(4);
  expect(shapes.size).toBe(1);
  const a = await buildIg227({ seed: 311, glow: 0 }, "eco"),
    b = await buildIg227({ seed: 311, glow: 3 }, "eco");
  expect(a.meshes.map((v) => hash(v.positions))).toEqual(b.meshes.map((v) => hash(v.positions)));
  expect(a.meshes[0]?.positions.buffer).not.toBe(b.meshes[0]?.positions.buffer);
  expect(a.meshes.flatMap((v) => (v.surfaceMap ? [hash(v.surfaceMap.rgba)] : []))).toEqual(
    b.meshes.flatMap((v) => (v.surfaceMap ? [hash(v.surfaceMap.rgba)] : [])),
  );
});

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

it("composes yaw after local roll with both carrier pins fixed, including reverse and reset", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    for (const lod of [0, 1, 2]) {
      const scale = lod === 1 ? 0.54 : 1,
        track = 5.76,
        steer = 12;
      const m = await buildIg227({ lod, scale, track, steer }, "eco");
      const live = instance(m, scene),
        twin = instance(m, scene);
      const left = "ig227.left.bogie",
        right = "ig227.right.bogie";
      expect(live.player.controlForPart(left + ".bow")?.id).toBe("left-steer");
      expect(live.player.controlForPart(left + ".ring.shoe0.shoe")?.id).toBe("left-roll");
      expect(live.player.controlForPart("ig227.left.arm.fore")).toBeUndefined();
      const stock = hash(m.contact);
      live.set("left-steer", 1);
      live.set("right-steer", 0);
      live.set("left-roll", 0.25);
      live.set("right-roll", 0.75);
      live.player.advance(5);
      for (const [s, id] of [
        [-1, left],
        [1, right],
      ] as const) {
        const x = (s * track) / 2,
          r = 3.4,
          t = (-s * steer * Math.PI) / 180,
          ct = Math.cos(t),
          st = Math.sin(t),
          k = x - 0.42 * s;
        const P = (x: number, y: number, z: number) => new Vector3(x * scale, y * scale, z * scale);
        const yaw = (y: number, z: number) =>
          P(k + (x - k) * ct + z * st, y, z * ct - (x - k) * st);
        const pole = P(x, r * 2, 0),
          pin = P(k, 1.54, 0);
        expect(Vector3.Distance(live.point(id, pin), pin)).toBeLessThan(1e-5);
        expect(Vector3.Distance(live.point(id + ".bow", pole), yaw(2 * r, 0))).toBeLessThan(1e-5);
        expect(Vector3.Distance(live.point(id + ".ring", pole), yaw(r, -s * r))).toBeLessThan(1e-5);
        expect(Vector3.Distance(twin.point(id + ".ring", pole), pole)).toBeLessThan(1e-6);
      }
      live.set("left-steer", 0.5);
      live.set("left-roll", 1);
      live.player.advance(5);
      const top = new Vector3((-scale * track) / 2, scale * 6.8, 0);
      expect(Vector3.Distance(live.point(left + ".ring", top), top)).toBeLessThan(1e-5);
      live.set("left-roll", 0);
      live.player.advance(0.9);
      expect(live.point(left + ".ring", top).length()).toBeCloseTo((scale * track) / 2, 5);
      live.player.initial();
      live.player.advance(5);
      expect(live.player.atRest()).toBe(true);
      expect(hash(m.contact)).toBe(stock);
      live.player.dispose();
      twin.player.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

/** @param model - Original unpartitioned stock. @param params - The
 * admitted clearance limits. The carrier co-yaws, so a conservative
 * slab/annulus test covers every combination of steering and roll. */
function clearance(model: Model, params: typeof ig227Defaults) {
  const h = params.band * 0.5 + 0.038,
    inner = (3.4 - params.depth) * Math.cos(Math.PI / (2 * params.sectors));
  const right = params.track * 0.5;
  for (const mesh of model.meshes) {
    if (!mesh.surfaces) throw Error("Missing surface metadata");
    for (const face of mesh.surfaces) {
      if (!face.part.startsWith("ig227.right.bogie") || face.part.includes(".ring")) continue;
      for (let i = face.firstIndex; i < face.firstIndex + face.indexCount; i += 3) {
        let low = Infinity,
          high = -Infinity,
          maxR = 0;
        const corners: Vector3[] = [];
        for (let j = 0; j < 3; j++) {
          const p = Vector3.FromArray(mesh.positions, 3 * Number(mesh.indices[i + j])).scale(
            1 / params.scale,
          );
          p.x -= right;
          p.y -= 3.4;
          low = Math.min(low, p.x);
          high = Math.max(high, p.x);
          maxR = Math.max(maxR, Math.hypot(p.y, p.z));
          corners.push(p);
        }
        if (high < -h || low > h || maxR < inner) continue;
        // External toes: project the whole triangle onto its radial bisector;
        // vertex radii alone would miss clipping by a long chord.
        const sum = corners.reduce((v, p) => v.add(p), Vector3.Zero()),
          r = Math.hypot(sum.y, sum.z);
        if (corners.some((p) => (p.y * sum.y + p.z * sum.z) / r <= 3.4))
          throw Error("Ring clearance: " + face.part);
      }
    }
  }
}
it("keeps the moving ring envelope clear through all guide cheeks and curved toes", async () => {
  for (const lod of [0, 1, 2])
    for (const band of [0.19, 0.29]) {
      const p = decodeIg227({
        lod,
        depth: 0.57,
        band,
        sectors: 12,
        track: 5.5,
        arc: 0.15,
        steer: 12,
      });
      clearance(await buildIg227(p, "eco", "eco"), p);
    }
});

it("keeps opposed steering and partial roll through a Near → Far handoff", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const a = await buildIg227({}, "eco");
    const first = instance(a, scene);
    first.set("left-steer", 0.26);
    first.set("right-steer", 0.84);
    first.set("left-roll", 0.41);
    first.set("right-roll", 0.64);
    first.player.advance(0.3);
    const next = bindMechanisms(await buildIg227({ lod: 2 }, "eco"));
    const draws = next.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
    const revived = createInteractionPlayer(
      next.mechanisms,
      draws,
      () => {},
      first.player.checkpoint(),
      [],
      undefined,
      next,
    );
    for (const t of [0, 0.1, 0.7, 3]) {
      first.player.advance(t);
      revived.advance(t);
      for (const c of first.player.controls) {
        if (c.id === "optic") continue;
        const d = revived.controls.find((ctrl) => ctrl.id === c.id);
        if (!d) throw Error("Missing live control");
        expect(revived.read(d)).toEqual(first.player.read(c));
      }
    }
    revived.dispose();
    first.player.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("picks the front lens, repeated cheek plates and the clear hub independently", async () => {
  for (const lod of [0, 1, 2]) {
    const live = bindMechanisms(await buildIg227({ lod }, "eco"));
    // Exercise actual triangle owners after partition. The coarse parked
    // contact soup is deliberately excluded from optical queries.
    const first = (eye: Vector3, toward: Vector3) => {
      const line = new Ray(eye, toward);
      let closest = Infinity,
        owner: string | undefined;
      for (const mesh of live.meshes) {
        const corner = (i: number) =>
          Vector3.FromArray(mesh.positions, 3 * Number(mesh.indices[i]));
        for (const range of mesh.surfaces ?? []) {
          for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
            const mark = line.intersectsTriangle(corner(i), corner(i + 1), corner(i + 2));
            if (mark && mark.distance >= 0 && mark.distance < closest) {
              owner = range.part;
              closest = mark.distance;
            }
          }
        }
      }
      return owner;
    };
    const side = new Vector3(-1, 0, 0);
    expect(first(new Vector3(7, 4.53, 0.019), side)).toBeUndefined();
    expect(first(new Vector3(7, 6.64, 0.019), side)).toBe("ig227.right.bogie.ring.shoe8.positive");
    expect(first(new Vector3(-7, 6.64, 0.019), side.negate())).toBe(
      "ig227.left.bogie.ring.shoe8.negative",
    );
    expect(first(new Vector3(0.012, 2.567, 7), new Vector3(0, 0, -1))).toBe("ig227.head.visor.eye");
  }
});
it("keeps continuous crown normals across rings, material seams and LOD", async () => {
  let previousCount = Infinity;
  let expected: ReadonlyMap<string, Vector3> | undefined;
  for (const lod of [0, 1, 2]) {
    const a = await buildIg227({ lod }, "eco", "ultra");
    const lookup = new Map<string, Vector3>();
    const epsilon = 1e-5;
    for (const m of a.meshes) {
      const normals = m.normals;
      if (!normals) throw Error("Missing normalized cowl");
      for (const s of m.surfaces ?? []) {
        if (!/^ig227\.head(?:\.(?:cap|crest|leftVent|rightVent|backVent))?$/u.test(s.part))
          continue;
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
          const v = Number(m.indices[i]) * 3;
          const p = Vector3.FromArray(m.positions, v);
          if (p.y < 2.355 + epsilon) continue; // Ignore the intentional lip crease.
          const n = Vector3.FromArray(normals, v);
          const id = p
            .asArray()
            .map((x) => Math.round(x / epsilon))
            .join("/");
          const seen = lookup.get(id);
          if (seen) expect(Vector3.Distance(n, seen)).toBeLessThan(epsilon);
          else lookup.set(id, n);
        }
      }
    }
    expect(lookup.size).toBeLessThan(previousCount);
    previousCount = lookup.size;
    const cards = [
      [0, 3.171, 0],
      [0, 2.993, -0.5420252],
      [0, 2.802, 0.753302],
    ] as const;
    for (const [x, y, z] of cards) {
      const key = [...lookup.keys()].find((s) => {
        const [a, b, c] = s.split("/").map(Number);
        return (
          Math.abs(Number(a) * epsilon - x) < epsilon &&
          Math.abs(Number(b) * epsilon - y) < epsilon &&
          Math.abs(Number(c) * epsilon - z) < 0.015
        );
      });
      const current = key && lookup.get(key);
      if (!key || !current) throw Error("Missing retained crown sample");
      if (expected) {
        const prior = expected.get(key);
        if (!prior) throw Error("LOD changed crown profile");
        expect(Vector3.Distance(prior, current)).toBeLessThan(epsilon);
      }
    }
    expected = lookup;
  }
});
