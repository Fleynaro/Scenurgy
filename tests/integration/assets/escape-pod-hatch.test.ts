import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { composePoses, type AssetConstruction, type GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildEscapePodHatch,
  buildEscapePodInterior,
  escapePodCards,
  escapePodThreshold,
  cabinZ,
} from "@scenurgy/star-wars-pack/props/invisible-hand/escape-pod-hatch";

const cards = escapePodCards({ namespace: "star-wars", version: "1.0.0" });
const levels = [0, 1, 2] as const;
const names = ["near", "mid", "far"] as const;

type Plane = Pick<GalleryMesh, "positions"> & Partial<Pick<GalleryMesh, "indices" | "surfaces">>;
/** Orthographic Z probe against the actual triangles. Barycentric depth
 * prevents an opaque bulkhead at the rear from counting as a sealed door.
 * Rotate the axes for downward stair probes. No builder path labels involved. */
function first(
  meshes: readonly Plane[],
  x: number,
  y: number,
  low = -0.8,
  high = 0.3,
  down = false,
) {
  let best = low,
    owner: string | undefined;
  for (const { positions: p, indices, surfaces } of meshes) {
    const n = indices?.length ?? p.length / 3;
    const a = down ? 2 : 1,
      b = down ? 1 : 2;
    for (let i = 0; i < n; i += 3) {
      const u = 3 * (indices?.[i] ?? i),
        v = 3 * (indices?.[i + 1] ?? i + 1),
        w = 3 * (indices?.[i + 2] ?? i + 2);
      const x0 = p[u] ?? NaN,
        y0 = p[u + a] ?? NaN;
      const dx = (p[v] ?? NaN) - x0,
        dy = (p[v + a] ?? NaN) - y0;
      const ex = (p[w] ?? NaN) - x0,
        ey = (p[w + a] ?? NaN) - y0;
      const det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-10) continue;
      const t = ((x - x0) * ey - (y - y0) * ex) / det,
        s = ((y - y0) * dx - (x - x0) * dy) / det;
      if (t < -1e-6 || s < -1e-6 || t + s > 1.000001) continue;
      const z = (1 - s - t) * (p[u + b] ?? NaN) + t * (p[v + b] ?? NaN) + s * (p[w + b] ?? NaN);
      if (z > high || z < best) continue;
      best = z;
      owner =
        surfaces?.find((r) => i >= r.firstIndex && i < r.firstIndex + r.indexCount)?.part ??
        "collision";
    }
  }
  return owner ? { owner, depth: best } : undefined;
}
function signature(meshes: readonly GalleryMesh[]) {
  const hash = createHash("sha256");
  for (const m of meshes) {
    if (!m.normals) throw Error("Missing normals");
    hash.update(m.positions).update(m.normals).update(m.indices);
  }
  return hash.digest("hex");
}
function mount(c: AssetConstruction, name: string) {
  const port = c.attachments.find((x) => x.id === name);
  if (!port) throw Error("Missing attachment " + name);
  const parent = c.parts.find((p) => p.id === port.part);
  if (!parent || (parent.parent && parent.parent !== c.parts[0]?.id))
    throw Error("Expected root or directly mounted part");
  return { ...port, pose: composePoses(parent.pose, port.pose) };
}
it.each(levels)("keeps the moving leaf poses in optical and collision space at LOD %s", (lod) => {
  const poses = [0, 0.17, 0.5, 0.79, 1].map((openFraction) =>
    buildEscapePodHatch(lod, { openFraction }),
  );
  const ids = poses[0]?.construction.parts.map((x) => x.id);
  for (const [i, p] of poses.entries()) {
    expect(p.construction.parts.map((x) => x.id)).toEqual(ids);
    for (const mesh of [p.meshes, [{ positions: p.contact }]]) {
      // Trace both halves. The inner sample clears first; broad side paths
      // must remain blocked even when a narrow centre ray could pass.
      for (const sign of [-1, 1]) {
        for (const [x, clearAt] of [
          [0.072, 1],
          [0.234, 2],
          [0.463, 3],
          [0.695, 4],
        ] as const) {
          expect(Boolean(first(mesh, sign * x, 0.038))).toBe(i < clearAt);
        }
      }
      expect(first(mesh, 0.01, 0.727)).toBeDefined();
      if (i === 4) {
        for (const x of [-0.265, 0, 0.265])
          for (const y of [-0.63, -0.18, 0.2, 0.58]) expect(first(mesh, x, y)).toBeUndefined();
        expect(first(mesh, 0, 0, -2.3, 0.3)?.depth).toBeLessThan(-2);
      }
    }
    const optical = first(p.meshes, 0.048, 0.044, -2.3, 0.3);
    expect(optical?.owner).toMatch(i === 0 ? /right\.leading$/ : /cabin\.(rear|panel)$/);
    expect(first(p.meshes, 0, 0.822)?.owner).toMatch(/top\.status$/);
    expect(first(p.meshes, 1.065, 0)?.owner).toMatch(/marker$/);
  }
  expect(new Set(poses.map((p) => signature(p.meshes))).size).toBe(5);
  expect(new Set(poses.map((p) => createHash("sha256").update(p.contact).digest("hex"))).size).toBe(
    5,
  );
});

it.each([1.2, 1.55, 2.1])("makes the sill continuous at the cassette, D=%s", (diameter) => {
  const { floor, width } = escapePodThreshold(diameter);
  const p = buildEscapePodHatch(0, { openFraction: 1, diameter, treadCount: 0 });
  expect(mount(p.construction, "wall")).toMatchObject({
    contract: "star-wars:escapePod.wallMount",
    version: 1,
    pose: { position: [0, 0, 0], rotation: [0, 1, 0, 0] },
  });
  expect(mount(p.construction, "crown").pose.position[1]).toBeCloseTo(diameter / 2 + 0.525);
  for (const mesh of [p.meshes, [{ positions: p.contact }]]) {
    for (const z of [0.198, 0, -0.19, cabinZ + 0.001, cabinZ - 0.001, -1.42]) {
      for (const x of [-0.4 * width, 0, 0.4 * width])
        expect(first(mesh, x, z, floor - 0.08, floor + 0.08, true)?.depth).toBeCloseTo(floor, 5);
    }
  }
  const bare = buildEscapePodHatch(0, { withCapsule: false, diameter, openFraction: 1 });
  const loose = buildEscapePodInterior(0, { diameter });
  const rear = mount(bare.construction, "rear");
  expect(rear).toMatchObject({
    contract: loose.mount.contract,
    version: loose.mount.version,
    required: true,
    pose: { rotation: [0, 1, 0, 0] },
  });
  expect(rear.pose.position[2]).toBeCloseTo(cabinZ);
  expect(loose.mount.pose).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0, 1] });
  for (const mesh of [bare.meshes, [{ positions: bare.contact }]])
    expect(first(mesh, 0, 0, -3)).toBeUndefined();
  for (const mesh of [loose.meshes, [{ positions: loose.contact }]]) {
    expect(first(mesh, 0, 0)).toBeUndefined();
    expect(first(mesh, 0, 0, -2)).toBeDefined();
  }
});

it.each(cards)(
  "rebuilds $name presets via the real installed provider and preserves LOD ownership",
  async (card) => {
    for (const preset of card.presets) {
      const controls: Record<string, number | boolean> = {};
      for (const [key, value] of Object.entries(preset.values)) {
        if (key === "lod") continue;
        if (typeof value === "string") throw Error("No style selector");
        controls[key] = value;
      }
      const make = card.id.endsWith("-hatch") ? buildEscapePodHatch : buildEscapePodInterior;
      const canonical = make(0, controls);
      let previous = Infinity;
      for (const lod of levels) {
        const value = make(lod, controls),
          { meshes, contact, construction: c } = value;
        const installed = await card.build({ ...preset.values, lod: names[lod] });
        expect(signature(installed.meshes)).toBe(signature(meshes));
        expect(c).toEqual(canonical.construction);
        expect(Buffer.from(contact.buffer)).toEqual(Buffer.from(canonical.contact.buffer));
        expect(contact.length).toBe(108 * c.colliders.length);
        const cap = c.lods[lod];
        if (!cap) throw Error("Missing LOD");
        const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
        const bytes = meshes.reduce(
          (n, m) =>
            n + m.indices.byteLength + m.positions.byteLength + (m.normals?.byteLength ?? 0),
          0,
        );
        expect(triangles).toBe(cap.maxTriangles);
        expect(triangles).toBeLessThan(previous);
        expect(bytes).toBeLessThanOrEqual(cap.maxBytes);
        previous = triangles;
        const ranges = meshes.flatMap((m) => m.surfaces ?? []);
        expect(new Set(ranges.map((s) => s.part))).toEqual(new Set(cap.exactParts));
        const owner = new Map(c.slots.map((s) => [s.id, s.part]));
        expect(ranges.every((r) => owner.get(r.slot) === r.part)).toBe(true);
        expect(cap.ports).toEqual(c.attachments.map((p) => p.id));
        expect(new Set(c.colliders.map((body) => body.id)).size).toBe(c.colliders.length);
        expect(meshes.some((m) => Number(m.emission) > 0)).toBe(true);
      }
    }
  },
);

it("rejects unsupported or malformed controls before emitting geometry", () => {
  for (const openFraction of [-1, 1.5, Infinity, NaN])
    expect(() => buildEscapePodHatch(0, { openFraction })).toThrow();
  expect(() => buildEscapePodHatch(0, { diameter: 0.01 })).toThrow();
  expect(() => buildEscapePodInterior(0, { ribCount: 2.5 })).toThrow();
  expect(() => buildEscapePodHatch(0, { withCapsule: 2 } as never)).toThrow();
});

it("decouples the luminous arc from the deck paint and the leaf on a non-tick pose", () => {
  const openFraction = 1 / 3;
  const p = buildEscapePodHatch(0, { openFraction, markerEmission: 1.47, emission: 0.62 });
  expect(p.meshes.find((m) => m.material.endsWith("finish.marker"))?.emission).toBe(1.47);
  expect(p.meshes.find((m) => m.material.endsWith("finish.indicator"))?.emission).toBe(0.62);
  expect(p.meshes.find((m) => m.material.endsWith("finish.standby"))?.emission).toBe(0.62);
  expect(p.meshes.find((m) => m.material.endsWith("finish.skin"))?.emission).toBeUndefined();
  for (const surfaces of [p.meshes, [{ positions: p.contact }]]) {
    expect(first(surfaces, 0.258, 0.01)).toBeUndefined();
    expect(first(surfaces, 0.263, 0.01)).toBeDefined();
  }
  const dark = buildEscapePodHatch(0, {
    openFraction,
    showMarker: false,
    markerEmission: 0,
    emission: 0,
  });
  expect(first(dark.meshes, 1.065, 0)?.owner).not.toMatch(/\.marker$/);
  expect(signature(dark.meshes)).not.toBe(signature(p.meshes));
  expect(Buffer.from(dark.contact.buffer)).toEqual(Buffer.from(p.contact.buffer));
});
it.each(cards)("emits valid $name meshes at crossed field extrema", async (card) => {
  for (const mode of [0, 1]) {
    const settings: Record<string, number | boolean> = {};
    for (const [i, field] of card.fields.entries()) {
      if (field.kind === "range") settings[field.key] = (i + mode) % 2 ? field.min : field.max;
      if (field.kind === "toggle") settings[field.key] = mode === 0;
    }
    for (const lod of levels) {
      const p = await card.build({ ...settings, lod: names[lod] });
      expect(p.meshes.length).toBeGreaterThan(0);
      for (const m of p.meshes) {
        expect(m.positions.every(Number.isFinite)).toBe(true);
        expect(m.normals?.every(Number.isFinite)).toBe(true);
        expect(m.indices.every((n) => n * 3 < m.positions.length)).toBe(true);
      }
    }
  }
});
