import { createHash } from "node:crypto";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { it, expect } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { indexGalleryParts } from "../../apps/client/gallery/semantic-parts";
import { aatGallery, aatSymbols, buildAat } from "@scenurgy/star-wars-pack/vehicles/aat";
type Model = Awaited<ReturnType<typeof buildAat>>;

/** @param model - Raw deck projection. @returns The SDK's accounting,
 * independent of the preview counters and shader resources. */
function validate(model: Model) {
  const digest = "a".repeat(64);
  return validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:aat.fixture", ""),
      digest,
      recipeVersion: 1,
      catalog: digest,
      packageDigest: digest,
      dependencyFingerprint: digest,
      construction: model.construction,
    },
    {
      recipe: digest,
      level: model.facts.LOD,
      schemaVersion: 1,
      geometry: model.meshes.map((m, i) => {
        if (!m.normals || !m.surfaces) throw Error("Incomplete draw");
        return {
          id: parseLocalId("draw." + String(i), ""),
          positions: m.positions,
          indices: m.indices,
          normals: m.normals,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
          surfaces: m.surfaces,
        };
      }),
    },
    { maxTriangles: 36000, maxBytes: 2600000, maxRecords: 4096 },
  );
}
const sha = (data: Float32Array | Uint8Array) => createHash("sha256").update(data).digest("hex");

it("keeps the actual surveyed shell, cockpit and stable proxies at all three distances", async () => {
  const symbols = new Set(aatSymbols.map((e) => e.id));
  for (const section of [0, 1]) {
    let count = Infinity,
      ref = "";
    for (const lod of [0, 1, 2] as const) {
      const bank = await buildAat({ lod, section }, "eco");
      const report = validate(bank);
      expect(report.triangles).toEqual(bank.facts.Triangles);
      expect(report.triangles).toBeLessThan(count);
      count = report.triangles;
      const c = bank.construction;
      expect(c.parts.every((p) => symbols.has(p.type))).toBe(true);
      expect(c.slots.every((s) => symbols.has(s.substance) && symbols.has(s.appearance))).toBe(
        true,
      );
      const digest = sha(bank.contact);
      if (lod === 0) ref = digest;
      expect(digest).toBe(ref);
      const collider = c.colliders[0];
      if (collider?.response !== "solid") throw Error("Missing fixed contact");
      expect(collider.shape).toEqual({ kind: "mesh", digest });
      const { min, max } = c.bounds;
      for (const v of [bank.contact, ...bank.meshes.map((m) => m.positions)]) {
        for (let i = 0; i < v.length; i++) {
          const k = (i % 3) as 0 | 1 | 2;
          if (!((v[i] ?? NaN) >= min[k] && (v[i] ?? NaN) <= max[k]))
            throw Error("Bounds " + String(i) + ": " + String(v[i]));
        }
      }
      expect(bank.meshes.length).toBeLessThanOrEqual(12);
      if (!section) console.info("AAT", bank.facts);
    }
  }
});
it("checks all presets and both independent scale extremes", async () => {
  for (const entry of aatGallery.presets) {
    const out = bindMechanisms(await aatGallery.build(entry.values));
    expect(out.mechanisms?.controls.map((c) => c.id)).toContain("roof-hatch");
  }
  for (const k of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      aatGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[k]]] : [])),
    );
    validate(await buildAat({ ...patch, lod: 0 }, "eco", "ultra"));
  }
});
it("uses new pigment per transfer; coating resolution never selects another silhouette", async () => {
  const colors = new Set<string>(),
    geometry = new Set<string>();
  for (const quality of ["eco", "standard", "hd", "ultra"] as const) {
    const out = await buildAat({}, quality);
    const plate = out.meshes.find((m) => m.material.endsWith(".shell"));
    if (!plate?.surfaceMap) throw Error("No new enamel");
    expect(plate.surfaceMap.width).toBe(
      { eco: 128, standard: 256, hd: 1024, ultra: 2048 }[quality],
    );
    colors.add(sha(plate.surfaceMap.rgba));
    geometry.add(sha(plate.positions));
    expect(
      new Set(
        out.meshes.flatMap((m) =>
          m.stock === "enamel" && m.surfaceMap ? [m.surfaceMap.rgba] : [],
        ),
      ).size,
    ).toBe(1);
  }
  expect(colors.size).toBe(4);
  expect(geometry.size).toBe(1);
  const a = await buildAat({}, "eco"),
    b = await buildAat({}, "eco");
  expect(a.meshes[0]?.positions.buffer).not.toBe(b.meshes[0]?.positions.buffer);
  expect(a.meshes.map((m) => sha(m.positions))).toEqual(b.meshes.map((m) => sha(m.positions)));
});
it("budgets detail separately from LOD without changing the contact surface", async () => {
  let count = 0,
    digest = "";
  for (const geometry of ["eco", "standard", "high", "ultra"] as const) {
    const m = await buildAat({}, "eco", geometry);
    expect(m.facts.Triangles).toBeGreaterThan(count);
    count = m.facts.Triangles;
    if (!digest) digest = sha(m.contact);
    expect(sha(m.contact)).toBe(digest);
  }
});
it("rejects fractional LOD, invalid access limits and non-finite dimensions", async () => {
  for (const patch of [{ lod: 1.5 }, { height: NaN }, { lidAngle: 180 }, { seconds: 0 }])
    await expect(buildAat(patch)).rejects.toThrow();
});

/** @param buffer - Transformed triangle XYZ stream, from a real Models
 * partition or the contact mesh. @param x - Lateral metre. @param z -
 * Fore/aft metre. @param ceiling - First allowed height below a probe.
 * @returns Highest physical triangle under this point (double-sided).
 * Do not rely on labels, bounds, or the player's reported target. */
function surface(buffer: Float32Array, x: number, z: number, ceiling = Infinity) {
  let hit = -Infinity;
  for (let i = 0; i < buffer.length; i += 9) {
    const a = buffer[i] ?? NaN,
      b = buffer[i + 1] ?? NaN,
      c = buffer[i + 2] ?? NaN;
    const u = (buffer[i + 3] ?? NaN) - a,
      v = (buffer[i + 5] ?? NaN) - c;
    const l = (buffer[i + 6] ?? NaN) - a,
      h = (buffer[i + 8] ?? NaN) - c;
    const det = u * h - v * l;
    if (Math.abs(det) < 1e-10) continue;
    const s = ((x - a) * h - (z - c) * l) / det,
      t = ((z - c) * u - (x - a) * v) / det;
    if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
    const y = b + s * ((buffer[i + 4] ?? NaN) - b) + t * ((buffer[i + 7] ?? NaN) - b);
    if (y < ceiling && y > hit) hit = y;
  }
  return hit;
}

it("a real Models opening clears the coaming, reaches the seat and closes again", async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    for (const lod of [0, 1, 2] as const) {
      const width = lod === 1 ? 1.14 : 1,
        height = lod === 1 ? 0.92 : 1,
        length = lod === 1 ? 0.93 : 1,
        scale = lod === 1 ? 0.67 : 1;
      const bank = await buildAat(
        { lod, width, height, length, scale, lidAngle: lod === 1 ? 93 : 117 },
        "eco",
      );
      const m = bindMechanisms(bank);
      const draws = m.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
      const player = createInteractionPlayer(m.mechanisms, draws, () => {});
      const control = player.controlForPart("aat.roof.lid");
      if (!control) throw Error("Unbound AAT hatch");
      expect(player.controlForPart("aat.roof.rim")).toBeUndefined();
      expect(player.controlForPart("aat.roof.lid.liner")?.id).toEqual("roof-hatch");
      const sample = () => {
        const out = new Float32Array(bank.facts.Triangles * 9);
        let j = 0;
        for (const { source, mesh } of draws) {
          const matrix = mesh.computeWorldMatrix(true);
          for (const i of source.indices) {
            const p = Vector3.TransformCoordinates(
              Vector3.FromArray(source.positions, 3 * i),
              matrix,
            );
            out[j++] = p.x;
            out[j++] = p.y;
            out[j++] = p.z;
          }
        }
        expect(j).toEqual(out.length);
        return out;
      };
      const closed = sample();
      player.target(control, 1);
      player.advance(3);
      const open = sample();
      player.target(control, 0);
      player.advance(3);
      const restored = sample();
      expect(player.atRest()).toBe(true);
      const sy = height * scale,
        sz = length * scale,
        sx = width * scale;
      // A grid, not just one lucky ray through a gap. All rays stay at
      // least 55 mm from the inside wall and clear the upper seat back.
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const x = i * 0.134 * sx,
            z = (-5.15 + 1.83608 + j * 0.134) * sz;
          const y = surface(closed, x, z);
          expect(y).toBeGreaterThan(3.76 * sy);
          expect(surface(restored, x, z)).toBeCloseTo(y, 5);
          expect(surface(open, x, z)).toBeLessThan(3.5 * sy);
          expect(surface(bank.contact, x, z)).toBeLessThan(3.5 * sy);
        }
      // Downward sight through the second opening must reach the lower landing.
      for (const x of [-0.17, 0, 0.17]) {
        const z = (-4.658 + 1.83608) * sz;
        expect(surface(open, x * sx, z, 3.05 * sy) / sy).toBeCloseTo(2.093 - 0.19905, 3);
        expect(surface(bank.contact, x * sx, z, 3.05 * sy) / sy).toBeCloseTo(2.093 - 0.19905, 3);
      }
      player.dispose();
      for (const { mesh } of draws) mesh.dispose();
    }
  } finally {
    engine.dispose();
  }
});

it("keeps picking separate on both sides of every Models material range", async () => {
  for (const lod of [0, 1, 2] as const) {
    const model = await buildAat({ lod }, "eco");
    const { meshes } = bindMechanisms(model);
    const picks = indexGalleryParts(meshes);
    for (const id of [
      "roof.lid",
      "roof.rim",
      "roof.lid.liner",
      "cabin.rung2",
      "cabin.observer.squab",
      "cabin.pilot.squab",
    ])
      expect(picks.byId.get("aat." + id)?.triangles).toBeGreaterThan(0);
    let total = 0;
    for (const [draw, mesh] of meshes.entries()) {
      for (const run of mesh.surfaces ?? []) {
        total += run.indexCount / 3;
        // Probe both boundaries after partition. A bad remap often puts
        // a lid face onto an adjacent static trim range, or vice versa.
        for (const face of [run.firstIndex / 3, (run.firstIndex + run.indexCount) / 3 - 1]) {
          const hit = picks.at(draw, face);
          if (hit?.part !== run.part || !hit.substance || hit.substance !== run.substance)
            throw Error("Owner or stock changed on cut: " + String(run.part));
        }
      }
    }
    expect(total).toBe(model.facts.Triangles);
  }
});

it("keeps the painted chart continuous across edges within one selected part", async () => {
  const m = await buildAat({}, "hd", "ultra");
  let paired = 0;
  for (const draw of m.meshes) {
    const map = draw.surfaceMap;
    if (!map) continue;
    for (const run of draw.surfaces ?? []) {
      const seen = new Map<string, number>();
      for (let i = run.firstIndex; i < run.firstIndex + run.indexCount; i++) {
        const vertex = draw.indices[i] ?? NaN;
        const at = 3 * vertex;
        const xyz = draw.positions.slice(at, at + 3).join(",");
        const previous = seen.get(xyz);
        if (previous === undefined) seen.set(xyz, vertex);
        else {
          paired++;
          if (
            map.uv[2 * vertex] !== map.uv[2 * previous] ||
            map.uv[2 * vertex + 1] !== map.uv[2 * previous + 1]
          ) {
            throw Error("Unstable texture coordinate inside " + run.part);
          }
        }
      }
    }
  }
  expect(paired).toBeGreaterThan(1000);
  expect(m.stage.lights).toHaveLength(2);
  expect(m.stage.lights?.[1]?.at[1]).toBeCloseTo(2.644 - 0.19905, 2);
});

it("uses a single exterior paint atlas, with directional dirt focused on the curved front lip", async () => {
  const weathered = await buildAat({ dirt: 1 }, "hd"),
    clean = await buildAat({ dirt: 0 }, "hd");
  const atlas = weathered.meshes.find((m) => m.stock === "enamel")?.surfaceMap,
    fresh = clean.meshes.find((m) => m.stock === "enamel")?.surfaceMap;
  if (!atlas || !fresh) throw Error("Missing AAT paint");
  expect(atlas.rgba).toHaveLength(fresh.rgba.length);
  const half = atlas.width / 2,
    span = half - 9;
  const read = (x: number, z: number) => {
    const i = Math.round(4 + ((x + 4) / 8) * span),
      j = half + Math.round(4 + ((z + 5) / 10) * span);
    const k = (j * atlas.width + i) * 4;
    return (fresh.rgba[k] ?? NaN) - (atlas.rgba[k] ?? NaN);
  };
  expect(
    Math.max(
      ...[-2.3, -1.6, -0.7, 0, 0.7, 1.6, 2.3].flatMap((x) =>
        [3.9, 4.2, 4.5, 4.7].map((z) => read(x, z)),
      ),
    ),
  ).toBeGreaterThan(24);
  expect(read(0, 0)).toBe(0);
  for (const draw of weathered.meshes.filter((m) => m.stock === "enamel")) {
    expect(draw.surfaceMap?.rgba).toBe(atlas.rgba);
    expect(draw.surfaces?.every((r) => !r.part.startsWith("aat.cabin."))).toBe(true);
  }
  expect(sha(weathered.contact)).toBe(sha(clean.contact));
});

it("replaces jagged skirt trim with matched shallow decorative insets without changing contact", async () => {
  let total = Infinity;
  for (const lod of [0, 1, 2] as const) {
    const model = await buildAat({ lod }, "eco", "ultra");
    expect(sha(model.contact)).toBe(
      "fe2610766cd4426582d393ae502ee24502eabe9b2387e5f3a949f61578fe06e7",
    );
    const faces = new Map<string, string[]>();
    const backingNormals = new Map<string, Set<string>>();
    for (const d of model.meshes) {
      for (const run of d.surfaces ?? []) {
        expect(run.part.startsWith("aat.skirt.inlay")).toBe(false);
        if (!run.part.startsWith("aat.skirt.recess.")) continue;
        const list = faces.get(run.part) ?? [];
        for (let i = run.firstIndex; i < run.firstIndex + run.indexCount; i++) {
          const v = 3 * (d.indices[i] ?? NaN);
          if (run.part.endsWith(".back")) {
            const set = backingNormals.get(run.part) ?? new Set<string>();
            set.add([d.normals?.[v], d.normals?.[v + 1], d.normals?.[v + 2]].join(","));
            backingNormals.set(run.part, set);
          }
          list.push(
            [Math.abs(d.positions[v] ?? NaN), d.positions[v + 1], d.positions[v + 2]].join(","),
          );
        }
        faces.set(run.part, list);
      }
    }
    for (const side of ["left", "right"])
      for (const i of [1, 2, 3]) {
        const stem = "aat.skirt.recess." + side + String(i);
        expect(faces.get(stem)?.length).toBeGreaterThan(0);
        expect(faces.get(stem + ".back")?.length).toBeGreaterThan(0);
      }
    let count = 0;
    for (const [key, surface] of faces)
      if (key.includes(".left")) {
        expect(surface.slice().sort()).toEqual(
          faces.get(key.replace(".left", ".right"))?.slice().sort(),
        );
        count += surface.length;
      }
    expect(backingNormals.size).toBe(6);
    expect([...backingNormals.values()].every((set) => set.size === 1)).toBe(true);
    expect(count).toBeLessThan(total);
    total = count;
  }
});
