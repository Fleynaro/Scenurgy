import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  composePoses,
  rotateVector,
  type GalleryMesh,
  type LocalPose,
  type AssetConstruction,
  type AttachmentPort,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildHangarEquipment,
  equipmentKinds,
  hangarEquipmentCards,
  planHangarEquipment,
  placeHangarEquipment,
  type EquipmentKind,
  type EquipmentEdits,
} from "@scenurgy/star-wars-pack/props/invisible-hand/hangar-equipment";

type Source = Pick<GalleryMesh, "positions"> & Partial<Pick<GalleryMesh, "indices">>;
/** @param meshes - Either actual optical draws or an unindexed contact soup.
 * @param at - Probe centre in the assembled building frame. @param dir -
 * Unit vector, tested symmetrically in both directions. @param radius - Half
 * span in metres. @returns A two-sided segment–triangle hit, without relying
 * on a portal flag, authored heading convention or local mesh transform. */
function blocked(meshes: readonly Source[], at: Vec3, dir: Vec3, radius: number) {
  const [x, y, z] = at,
    [dx, dy, dz] = dir;
  for (const { positions: p, indices } of meshes) {
    const count = indices?.length ?? p.length / 3;
    for (let i = 0; i < count; i += 3) {
      const a = 3 * (indices?.[i] ?? i),
        b = 3 * (indices?.[i + 1] ?? i + 1),
        c = 3 * (indices?.[i + 2] ?? i + 2);
      const ax = p[a] ?? NaN,
        ay = p[a + 1] ?? NaN,
        az = p[a + 2] ?? NaN;
      const ux = (p[b] ?? NaN) - ax,
        uy = (p[b + 1] ?? NaN) - ay,
        uz = (p[b + 2] ?? NaN) - az;
      const vx = (p[c] ?? NaN) - ax,
        vy = (p[c + 1] ?? NaN) - ay,
        vz = (p[c + 2] ?? NaN) - az;
      const hx = dy * vz - dz * vy,
        hy = dz * vx - dx * vz,
        hz = dx * vy - dy * vx;
      const determinant = ux * hx + uy * hy + uz * hz;
      if (Math.abs(determinant) < 1e-11) continue;
      const sx = x - ax,
        sy = y - ay,
        sz = z - az;
      const u = (sx * hx + sy * hy + sz * hz) / determinant;
      if (u < -1e-6 || u > 1.000001) continue;
      const qx = sy * uz - sz * uy,
        qy = sz * ux - sx * uz,
        qz = sx * uy - sy * ux;
      const v = (dx * qx + dy * qy + dz * qz) / determinant;
      if (v < -1e-6 || u + v > 1.000001) continue;
      const t = (vx * qx + vy * qy + vz * qz) / determinant;
      if (Math.abs(t) <= radius) return true;
    }
  }
  return false;
}

const levels = [0, 1, 2] as const;
const modes = ["near", "mid", "far"] as const;
const cards = hangarEquipmentCards({ namespace: "star-wars", version: "1.0.0" });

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

it.each(equipmentKinds)(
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
      const physical = planHangarEquipment(kind, edits).construction;
      const reach = new Set<string>();
      let previous = Infinity;
      for (const lod of levels) {
        const result = buildHangarEquipment(kind, lod, edits);
        const { meshes, construction: c, contact } = result;
        expect(c).toEqual(physical);
        const limits = c.lods[lod];
        if (!limits) throw Error("Missing declared LOD");
        const rendered = await card.build({ ...edits, lod: modes[lod] });
        const digest = fingerprint(meshes);
        expect(fingerprint(rendered.meshes)).toBe(digest);
        visible.add(digest);
        expect(meshes.length).toBeLessThanOrEqual(10);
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

it.each(equipmentKinds)(
  "seats every %s load on its own measured surface at all three levels",
  (kind) => {
    for (const lod of levels) {
      const { mount, construction: c, contact, meshes, bounds } = buildHangarEquipment(kind, lod);
      const surface =
        kind === "wall-tanks"
          ? "wall"
          : kind === "ground-arm" || kind === "utility-cylinder"
            ? "deck"
            : "ceiling";
      expect(mount.id).toBe(surface);
      expect(c.attachments[0]).toEqual(mount);
      expect(c.supports).toHaveLength(kind === "utility-cylinder" ? 3 : 1);
      const face =
        surface === "wall" ? bounds.min[2] : surface === "deck" ? bounds.min[1] : bounds.max[1];
      expect(face).toBeCloseTo(0, 7);
      const up: Vec3 = surface === "wall" ? [0, 0, 1] : [0, 1, 0];
      for (const foot of c.supports) {
        const at = frame(c, foot).position;
        expect(at[surface === "wall" ? 2 : 1]).toBeCloseTo(0, 7);
        expect(blocked(owner(meshes, foot.part), at, up, 0.0001)).toBe(true);
        expect(blocked([{ positions: contact }], at, up, 0.0001)).toBe(true);
      }
    }
  },
);

it("folds a third link into a pedestal, retaining two real tool pads and free space between", () => {
  for (const kind of ["ground-arm", "ceiling-arm"] as const)
    for (const lod of levels) {
      const {
        meshes,
        construction: c,
        contact,
      } = buildHangarEquipment(kind, lod, {
        shoulder: 16,
        elbow: -23,
        extension: 1.61,
        reachAngle: 29,
        wrist: -15,
        fork: true,
        mouth: 0.43,
      });
      const pads = c.attachments.slice(1).map((port) => {
        const pad = frame(c, port);
        const dir = rotateVector([0, 0, 1], pad.rotation);
        expect(port.contract).toBe("star-wars:handling.toolFace");
        expect(blocked(owner(meshes, port.part), pad.position, dir, 0.0001)).toBe(true);
        expect(blocked([{ positions: contact }], pad.position, dir, 0.0001)).toBe(true);
        return pad;
      });
      const [left, right] = pads;
      if (!left || !right || pads.length !== 2) throw Error("Missing open gripper");
      expect(right.position[0] - left.position[0]).toBeGreaterThan(0.43);
      const dir = rotateVector([0, 0, 1], left.rotation);
      const centre: Vec3 = [0, left.position[1], left.position[2]];
      for (const surface of [meshes, [{ positions: contact }]])
        expect(blocked(surface, centre, dir, 0.15)).toBe(false);
    }
});

it("keeps holes in the drum row and a cable festoon; service labels can be omitted", () => {
  for (const lod of levels) {
    const drums = buildHangarEquipment("utility-cylinder", lod, {
      count: 2,
      pitch: 1.27,
      radius: 0.43,
      turn: 64,
      twist: 77,
      label: false,
      phase: 2,
    });
    expect(drums.construction.parts.some((p) => p.id.endsWith(".label"))).toBe(false);
    expect(
      drums.construction.slots.filter((s) => s.part.endsWith(".dome")).map((s) => s.appearance),
    ).toEqual(["star-wars:handling.finish.steel", "star-wars:handling.finish.amber"]);
    for (const surface of [drums.meshes, [{ positions: drums.contact }]]) {
      expect(blocked(surface, [0, 0.61, 0], [0, 1, 0], 1)).toBe(false);
      expect(blocked(surface, [0.636, 0.61, 0], [0, 1, 0], 1)).toBe(true);
    }
    const cable = buildHangarEquipment("cable-harness", lod, {
      sag: 1.8,
      overlap: 0.78,
      cables: 4,
      radius: 0.041,
    });
    for (const surface of [cable.meshes, [{ positions: cable.contact }]]) {
      expect(blocked(surface, [0, -0.65, 0], [0, 0, 1], 1)).toBe(false);
      expect(blocked(surface, [0, -2.056, 0], [0, 0, 1], 1)).toBe(true);
    }
  }
});

it("transforms disjoint contact boxes and surface owners once and never mutates the source", () => {
  const placement = { id: "crane.b", at: [-7, 17, -12.6] as Vec3, yaw: 0.84 },
    meshes: GalleryMesh[] = [];
  const raw = buildHangarEquipment("ceiling-arm", 2);
  const item = placeHangarEquipment(meshes, 2, "ceiling-arm", placement);
  expect(item.mount.id).toBe("crane.b.ceiling");
  expect(item.construction).toEqual(raw.construction);
  expect(
    meshes.every((m) =>
      m.surfaces?.every((s) => s.slot.startsWith("crane.b.") && s.part.startsWith("crane.b.")),
    ),
  ).toBe(true);
  const co = Math.cos(placement.yaw),
    si = Math.sin(placement.yaw);
  function error(local: Float32Array, world: Float32Array) {
    let max = 0;
    for (let i = 0; i < local.length; i += 3) {
      const x = local[i] ?? NaN,
        y = local[i + 1] ?? NaN,
        z = local[i + 2] ?? NaN;
      max = Math.max(
        max,
        Math.abs((world[i] ?? NaN) - (-7 + co * x + si * z)),
        Math.abs((world[i + 1] ?? NaN) - (17 + y)),
        Math.abs((world[i + 2] ?? NaN) - (-12.6 + co * z - si * x)),
      );
    }
    return max;
  }
  expect(error(raw.contact, item.contact)).toBeLessThan(0.000005);
  for (const [i, m] of meshes.entries()) {
    const local = raw.meshes[i];
    if (!local) throw Error("Missing local batch");
    expect(error(local.positions, m.positions)).toBeLessThan(0.000005);
  }
  expect(item.plan.bounds).toEqual(raw.bounds);
  expect(item.bounds.max[1]).toBe(17);
});

it("rejects impossible or misspelled edits before publishing a partial occurrence", () => {
  const cases: [EquipmentKind, EquipmentEdits][] = [
    ["ground-arm", { extension: 0.41 }],
    ["ceiling-arm", { wrist: 26.1 }],
    ["utility-cylinder", { pitch: 0.52 }],
    ["utility-cylinder", { count: 7 }],
    ["wall-tanks", { length: 1.35, straps: 4, strapDepth: 0.32, diameter: 1.35 }],
    ["duct-fan", { offset: NaN }],
    ["cable-harness", { radius: 0.087, separation: 0.13 }],
    ["cable-harness", { span: 2.37, sag: 3.75 }],
    ["duct-fan", { emmission: 0.6 }],
  ];
  const meshes: GalleryMesh[] = [];
  for (const [kind, edits] of cases)
    expect(() =>
      placeHangarEquipment(meshes, 0, kind, { id: "test", at: [0, 0, 0], yaw: 0 }, edits),
    ).toThrow();
  expect(meshes).toHaveLength(0);
});
