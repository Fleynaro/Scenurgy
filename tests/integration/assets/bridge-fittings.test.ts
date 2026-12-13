import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  applyPose,
  composePoses,
  rotateVector,
  type GalleryMesh,
  type LocalPose,
  type AssetConstruction,
  type AttachmentPort,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildBridgeFitting,
  bridgeFittingKinds,
  bridgeFittingCards,
  planBridgeFitting,
  placeBridgeFitting,
  type BridgeFittingKind,
  type BridgeFittingEdits,
} from "@scenurgy/star-wars-pack/props/invisible-hand/command-bridge-fittings";

const levels = [0, 1, 2] as const;
const modes = ["near", "mid", "far"] as const;
const cards = bridgeFittingCards({ namespace: "star-wars", version: "2.0.0" });

/** A part's range, not its material batch: another part with the same finish
 * touching this plane must not stand in for a missing shoe or ceiling flange. */
function owner(meshes: readonly GalleryMesh[], id: string) {
  return meshes.flatMap(
    (m) =>
      m.surfaces
        ?.filter((s) => s.part === id)
        .map((s) => ({
          positions: m.positions,
          indices: m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount),
        })) ?? [],
  );
}

/** Resolve a load port or an end pad through every measured parent centre. */
function frame(c: AssetConstruction, port: AttachmentPort): LocalPose {
  let pose = port.pose,
    part = c.parts.find((p) => p.id === port.part);
  for (let i = 0; i < c.parts.length && part; i++) {
    pose = composePoses(part.pose, pose);
    const parent = part.parent;
    if (!parent) return pose;
    part = c.parts.find((p) => p.id === parent);
  }
  throw Error("Orphaned or cyclic prop frame");
}
function fingerprint(meshes: readonly GalleryMesh[]) {
  const h = createHash("sha256");
  for (const m of meshes) {
    if (!m.normals) throw Error("Missing equipment normals");
    h.update(m.positions).update(m.normals).update(m.indices);
  }
  return h.digest("hex");
}

it.each(bridgeFittingKinds)(
  "rebuilds all %s workshop variants through the real SDK provider",
  async (kind) => {
    const card = cards.find((x) => x.id === "invisible-hand-" + kind);
    if (!card) throw Error("No matching workshop card");
    expect(card.presets).toHaveLength(3);
    const visible = new Set<string>();
    for (const preset of card.presets) {
      const edits: Record<string, number | boolean> = {};
      for (const [k, v] of Object.entries(preset.values)) {
        if (k === "lod") continue;
        if (typeof v === "string") throw Error("Unexpected style selector");
        edits[k] = v;
      }
      const physical = planBridgeFitting(kind, edits).construction;
      const reach = new Set<string>();
      let previous = Infinity;
      for (const lod of levels) {
        const result = buildBridgeFitting(kind, lod, edits);
        const { meshes, construction: c, contact } = result;
        expect(c).toEqual(physical);
        const limits = c.lods[lod];
        if (!limits) throw Error("Missing declared LOD");
        const rendered = await card.build({ ...edits, lod: modes[lod] });
        const digest = fingerprint(meshes);
        expect(fingerprint(rendered.meshes)).toBe(digest);
        visible.add(digest);
        expect(meshes.length).toBeLessThanOrEqual(8);
        const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
        expect(triangles).toBe(limits.maxTriangles);
        expect(triangles).toBeLessThan(previous);
        previous = triangles;
        const bytes = meshes.reduce(
          (n, m) =>
            n + m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength,
          0,
        );
        expect(bytes).toBeLessThanOrEqual(limits.maxBytes);
        const ranges = meshes.flatMap((m) => m.surfaces ?? []);
        expect(new Set(ranges.map((r) => r.part))).toEqual(new Set(limits.exactParts));
        const owners = new Map<string, string>(c.slots.map((s) => [s.id, s.part]));
        expect(ranges.every((r) => owners.get(r.slot) === r.part)).toBe(true);
        expect(new Set(c.colliders.map((s) => s.id)).size).toBe(c.colliders.length);
        expect(contact).toHaveLength(108 * c.colliders.length);
        reach.add(createHash("sha256").update(contact).digest("hex"));
        expect(new Set([...c.supports, ...c.attachments].map((s) => s.id))).toEqual(
          new Set(limits.ports),
        );
      }
      expect(reach.size).toBe(1);
    }
    expect(visible.size).toBe(9);
  },
  30000,
);

/** A vertex near y=0 could belong to the wrong side of a hole. Check that
 * one of the actual coplanar triangles covers the support datum in XZ. */
function seats(p: Float32Array, indices?: Uint16Array | Uint32Array) {
  for (let i = 0; i < (indices?.length ?? p.length / 3); i += 3) {
    const vertex = (j: number) => 3 * (indices?.[i + j] ?? i + j);
    const a = vertex(0),
      b = vertex(1),
      c = vertex(2);
    if (![a, b, c].every((at) => Math.abs(p[at + 1] ?? Infinity) < 1e-7)) continue;
    const det = (i0: number, i1: number) =>
      (p[i0] ?? NaN) * (p[i1 + 2] ?? NaN) - (p[i1] ?? NaN) * (p[i0 + 2] ?? NaN);
    const d = [det(a, b), det(b, c), det(c, a)];
    if (d.every((n) => n >= -1e-7) || d.every((n) => n <= 1e-7)) return true;
  }
  return false;
}

it.each(bridgeFittingKinds)("sits %s on its real mating surface at every LOD", (kind) => {
  for (const lod of levels) {
    const {
      meshes,
      contact,
      construction: c,
      mount,
      bounds,
    } = buildBridgeFitting(kind, lod, { scale: 1.17 });
    const ceiling = kind === "bridge-pendant";
    expect(mount.contract).toBe(
      ceiling ? "star-wars:bridgeFit.ceilingMount" : "star-wars:hand.deckMount",
    );
    expect(mount.version).toBe(1);
    expect(c.attachments[0]).toEqual(mount);
    expect(c.supports).toHaveLength(1);
    const foot = c.supports[0];
    if (!foot) throw Error("Missing contact");
    for (const port of [mount, foot]) {
      const pose = frame(c, port);
      expect(pose.position.every((v) => Math.abs(v) < 1e-7)).toBe(true);
      expect(rotateVector([0, 0, 1], pose.rotation)[1]).toBeCloseTo(ceiling ? 1 : -1, 7);
    }
    expect((ceiling ? bounds.max : bounds.min)[1]).toBeCloseTo(0, 7);
    expect(owner(meshes, foot.part).some((o) => seats(o.positions, o.indices))).toBe(true);
    expect(seats(contact)).toBe(true);
  }
});

/** Identify all shoe corners on the selected joint, with no dependency on
 * the source extrusion implementation. Compare actual, rotated vertices on
 * the entire cut plane, not only the centre port. */
function seam(meshes: readonly GalleryMesh[], prefix: string, joint: LocalPose) {
  const out = new Set<string>(),
    [x, , z] = joint.position,
    [nx, , nz] = rotateVector([0, 0, 1], joint.rotation);
  for (const { positions: p, indices } of owner(meshes, prefix + ".bridge-console.shoe")) {
    for (const v of indices) {
      const a = p[3 * v] ?? NaN,
        b = p[3 * v + 1] ?? NaN,
        c = p[3 * v + 2] ?? NaN;
      if (Math.abs((a - x) * nx + (c - z) * nz) < 2e-6)
        out.add([a, b, c].map((n) => Math.round(n * 1e4)).join(":"));
    }
  }
  return out;
}
it.each([-84, -35, 0, 43, 84])("mates two independent rail cuts through %s degrees", (turn) => {
  for (const lod of levels) {
    const alpha = -0.48,
      beta = alpha + (turn * Math.PI) / 180;
    const start: Vec3 = [1, 0.24, -2.71],
      w = 3.64,
      v = 2.17,
      meshes: GalleryMesh[] = [];
    const left = placeBridgeFitting(
      meshes,
      lod,
      "bridge-console",
      { id: "a", at: start, yaw: alpha },
      { width: w, rightMiter: turn / 2, bays: 3 },
    );
    const at: Vec3 = [
      start[0] + (Math.cos(alpha) * w + Math.cos(beta) * v) / 2,
      start[1],
      start[2] - (Math.sin(alpha) * w + Math.sin(beta) * v) / 2,
    ];
    const right = placeBridgeFitting(
      meshes,
      lod,
      "bridge-console",
      { id: "b", at, yaw: beta },
      { width: v, leftMiter: -turn / 2, bays: 2 },
    );
    const endpoint = (a: typeof left, id: string) => {
      const port = a.construction.attachments.find((p) => p.id === id);
      if (!port) throw Error("Missing rail joint");
      expect(port.contract).toBe("star-wars:bridgeFit.railJoint");
      return composePoses(a.deckPose, frame(a.construction, port));
    };
    const j = endpoint(left, "right"),
      k = endpoint(right, "left");
    const nj = rotateVector([0, 0, 1], j.rotation),
      nk = rotateVector([0, 0, 1], k.rotation);
    for (const axis of [0, 1, 2] as const) {
      expect(j.position[axis]).toBeCloseTo(k.position[axis], 7);
      expect(nj[axis]).toBeCloseTo(-nk[axis], 7);
    }
    const corners = seam(meshes, "a", j);
    expect(corners.size).toBe(4);
    expect(seam(meshes, "b", k)).toEqual(corners);
    expect(left.bounds.max[1]).toBeCloseTo(1.32, 6);
    const raw = buildBridgeFitting("bridge-console", lod, {
      width: v,
      leftMiter: -turn / 2,
      bays: 2,
    });
    for (let i = 0; i < raw.contact.length; i += 3) {
      const origin: Vec3 = [
        raw.contact[i] ?? NaN,
        raw.contact[i + 1] ?? NaN,
        raw.contact[i + 2] ?? NaN,
      ];
      const world = applyPose(origin, right.deckPose);
      if (world.some((n, d) => Math.abs(n - (right.contact[i + d] ?? NaN)) > 3e-6))
        throw Error("Incorrect world transform");
    }
  }
});

it.each(bridgeFittingKinds)(
  "keeps %s extremal edits bounded, replayable and nondegenerate",
  async (kind) => {
    const card = cards.find((c) => c.id === "invisible-hand-" + kind);
    if (!card) throw Error("No controls");
    for (let mode = 0; mode < 4; mode++) {
      const edits: Record<string, number | boolean> = {};
      for (const [i, f] of card.fields.entries()) {
        const pick = mode < 2 ? mode === 1 : (i + mode) % 2 === 0;
        if (f.kind === "toggle") edits[f.key] = pick;
        else if (f.kind === "range") edits[f.key] = pick ? f.max : f.min;
        else expect(f.key).toBe("lod");
      }
      const { bounds, meshes, construction } = buildBridgeFitting(kind, 0, edits);
      const built = await card.build({ ...edits, lod: "near" });
      expect(fingerprint(meshes)).toBe(fingerprint(built.meshes));
      expect(construction.bounds).toEqual(bounds);
      let worst = 0,
        minArea = Infinity;
      for (const { positions: p, indices } of meshes) {
        for (let i = 0; i < p.length; i += 3) {
          for (const j of [0, 1, 2] as const) {
            const n = p[i + j] ?? NaN;
            worst = Math.max(worst, bounds.min[j] - n, n - bounds.max[j]);
          }
        }
        for (let i = 0; i < indices.length; i += 3) {
          const a = 3 * (indices[i] ?? NaN),
            b = 3 * (indices[i + 1] ?? NaN),
            c = 3 * (indices[i + 2] ?? NaN);
          const diff = (u: number, k: number) => (p[u + k] ?? NaN) - (p[a + k] ?? NaN);
          const cross = (j: number, k: number) => diff(b, j) * diff(c, k) - diff(b, k) * diff(c, j);
          minArea = Math.min(minArea, Math.hypot(cross(0, 1), cross(1, 2), cross(2, 0)));
        }
      }
      expect(worst).toBeLessThan(1e-6);
      expect(minArea).toBeGreaterThan(0);
    }
  },
);
it("switches off emission independently of finish, occupancy and geometry", () => {
  for (const kind of bridgeFittingKinds) {
    const on = buildBridgeFitting(kind, 0, { signal: 0x26abed, emission: 1.26 });
    const off = buildBridgeFitting(kind, 0, { signal: 0x26abed, emission: 0, wear: 0.93 });
    expect(on.construction).toEqual(off.construction);
    expect(fingerprint(on.meshes)).toBe(fingerprint(off.meshes));
    expect(on.meshes.some((m) => m.emission === 1.26)).toBe(true);
    expect(off.meshes.every((m) => !m.emission)).toBe(true);
    expect(off.meshes.every((m) => m.metallic !== undefined && m.roughness !== undefined)).toBe(
      true,
    );
  }
});
it("removes unused attachments and optical owners rather than hiding stand-ins", () => {
  const excludes = (kind: BridgeFittingKind, edits: BridgeFittingEdits, match: RegExp) => {
    const has = (values: BridgeFittingEdits) =>
      planBridgeFitting(kind, values).construction.parts.some((p) => match.test(p.id));
    expect(has({})).toBe(true);
    expect(has(edits)).toBe(false);
  };
  excludes("bridge-terminal", { wings: false }, /\.(starboard|port)/u);
  excludes("bridge-seat", { arms: false }, /\.elbow/u);
  excludes("bridge-pendant", { panels: 1 }, /\.monitor1/u);
  excludes("command-chair", { markers: false }, /\.beacon/u);
  excludes("bridge-console", { rearLights: false }, /\.bright/u);
});
it("rejects invalid settings and incomplete archived recipes before appending", async () => {
  const invalid: [BridgeFittingKind, BridgeFittingEdits][] = [
    ["command-chair", { rise: 0.18 }],
    ["bridge-terminal", { buttons: 2.1 }],
    ["bridge-pendant", { drop: NaN }],
    ["bridge-console", { leftMiter: -44 }],
    ["bridge-seat", { ligts: 4 }],
  ];
  const meshes: GalleryMesh[] = [];
  for (const [kind, edits] of invalid) {
    expect(() =>
      placeBridgeFitting(meshes, 0, kind, { id: "test", at: [0, 0, 0], yaw: 0 }, edits),
    ).toThrow();
  }
  const first = cards.at(0);
  if (!first) throw Error("No workshop card");
  await expect(first.build({ lod: "near", width: 1.2 })).rejects.toThrow();
  expect(meshes).toHaveLength(0);
});

/** Resolve the frontmost (+Z) or rearmost (−Z) *triangle*, never its
 * containing AABB. Projecting along Z turns the independent picking oracle
 * into a 2D barycentric interpolation retaining the exact draw range owner. */
function pick(meshes: readonly GalleryMesh[], x: number, y: number, side: 1 | -1) {
  let best = -Infinity;
  let hit: string | undefined;
  for (const mesh of meshes) {
    const { positions: p, indices: index } = mesh;
    for (const r of mesh.surfaces ?? []) {
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const a = 3 * (index[i] ?? NaN),
          b = 3 * (index[i + 1] ?? NaN),
          c = 3 * (index[i + 2] ?? NaN);
        const ax = p[a] ?? NaN,
          ay = p[a + 1] ?? NaN;
        const bx = (p[b] ?? NaN) - ax,
          by = (p[b + 1] ?? NaN) - ay;
        const cx = (p[c] ?? NaN) - ax,
          cy = (p[c + 1] ?? NaN) - ay;
        const det = bx * cy - by * cx;
        if (Math.abs(det) < 1e-11) continue;
        const u = ((x - ax) * cy - (y - ay) * cx) / det;
        const v = (bx * (y - ay) - by * (x - ax)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const z =
          side * ((1 - u - v) * (p[a + 2] ?? NaN) + u * (p[b + 2] ?? NaN) + v * (p[c + 2] ?? NaN));
        if (z > best) {
          best = z;
          hit = r.part;
        }
      }
    }
  }
  return hit;
}
it("picks exact rail cassettes through shared finish batches, not an occluded lamp", () => {
  for (const lod of levels) {
    const { meshes } = buildBridgeFitting("bridge-console", lod);
    for (const [i, x] of [-0.59, 0.61].entries()) {
      expect(pick(meshes, x, 0.21, -1)).toBe("bridge-console.bay" + String(i) + ".bright");
      expect(pick(meshes, x, 0.21, 1)).not.toBe("bridge-console.bay" + String(i) + ".bright");
    }
    const dark = buildBridgeFitting("bridge-console", lod, { rearLights: false });
    expect(pick(dark.meshes, -0.59, 0.21, -1)).toBe("bridge-console.bay0.skirt");
    const chair = buildBridgeFitting("bridge-seat", lod);
    // A vertical strip of daylight between the upper slats remains empty
    // for the observer, independent of the static box representation.
    expect(pick(chair.meshes, 0.01, 1.14 * 0.743, 1)).toBeUndefined();
    expect(pick(chair.meshes, 0.01, 1.14 * 0.804, 1)).toBe("bridge-seat.slat2");
  }
});
it("picks monitor hubs up close and the recessed screen behind omitted trim at distance", () => {
  const x = 1.55 * (-0.25 - 0.119 * 0.492),
    y = -2.4 + 0.52 * 0.531;
  for (const lod of levels) {
    const { meshes } = buildBridgeFitting("bridge-pendant", lod);
    expect(pick(meshes, x, y, 1)).toBe(
      "bridge-pendant.monitor0." + (lod === 0 ? "hub" : "display"),
    );
    expect(pick(meshes, x, y, -1)).not.toBe("bridge-pendant.monitor0.display");
  }
});
