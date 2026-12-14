import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { composePoses, type AssetConstruction, type GalleryMesh } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import {
  buildWalkInConsole,
  placeWalkInConsole,
  walkInConsoleGallery,
  walkInDefaults,
  walkInLayout,
  walkInMount,
  walkInSettings,
  linkWalkInConsole,
  walkInConsoleType,
  walkInConsoleProvider,
} from "@scenurgy/star-wars-pack/props/invisible-hand/walk-in-console";
import { axisHit, budget, draws, geometryDigest, witness } from "./starship-probes";

const levels = [0, 1, 2] as const,
  modes = ["near", "mid", "far"] as const;
const card = walkInConsoleGallery(starWarsManifest);
/** @returns A new pinned registry; a room or World cannot supply hidden defaults. */
async function fixture() {
  const digest = await canonicalHash(starWarsManifest);
  const pin = { namespace: starWarsManifest.namespace, version: starWarsManifest.version, digest };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (p) => Promise.resolve(p.digest === digest ? bytes : undefined),
  });
  const registry = new AssetRegistry(catalog, [linkWalkInConsole(pin)]);
  const op = registry.open(walkInConsoleType, walkInConsoleProvider, { setting: starWarsSetting });
  const frame = parseDurableId("fixture:hand", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("prop", ""),
  };
  const input = {
    frame,
    budget,
    token,
    catalog: catalog.lock,
    params: {},
    seed: parseWorldSeed(192),
    scope: { min: [-5, -5, -5], max: [5, 5, 5] } as const,
    feature: "fixture/hand",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
  };
  const control = { signal: new AbortController().signal };
  return { op, input, control, prepared: witness(await op.prepare(input, control)) };
}

/** @param meshes - Actual render batches, not a recipe hash.
 * @returns Bytewise fingerprint in material order. */
function signature(meshes: readonly GalleryMesh[]) {
  const h = createHash("sha256");
  for (const m of meshes) {
    if (!m.normals) throw Error("Missing palette normals");
    h.update(m.positions).update(m.normals).update(m.indices);
  }
  return h.digest("hex");
}

/** Project the whole triangle into XZ. The minimum distance of its AABB
 * to the +Z half-ray from the origin is a conservative lower bound for
 * the whole surface against a person walking from outside into the middle.
 * Works for both the indexed render meshes and the room's plain contact soup. */
function bodyClearance(positions: Float32Array, indices?: GalleryMesh["indices"]) {
  let distance = Infinity;
  for (let i = 0; i < (indices?.length ?? positions.length / 3); i += 3) {
    let lo = Infinity,
      hi = -Infinity,
      z = -Infinity;
    for (let j = i; j < i + 3; j++) {
      const o = 3 * (indices?.[j] ?? j),
        x = positions[o] ?? NaN;
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
      z = Math.max(z, positions[o + 2] ?? NaN);
    }
    distance = Math.min(distance, Math.hypot(Math.max(lo, -hi, 0), Math.min(0, z)));
  }
  return distance;
}

/** Inspect the production SDK compound itself, not the renderer envelope.
 * The front half-strip is guaranteed at its full requested width. At the
 * standing point we require clearance for a 60 cm diameter footprint. */
function clearance(c: AssetConstruction, throat: number) {
  const poses = new Map(c.parts.map((p) => [p.id, p.pose]));
  let lane = Infinity,
    standing = Infinity;
  const boxes = c.colliders.map((box) => {
    const parent = poses.get(box.part);
    if (!parent || box.response !== "solid" || box.shape.kind !== "box")
      throw Error("Missing solid proxy");
    const {
      position: [x, y, z],
      rotation,
    } = composePoses(parent, box.pose);
    if (rotation[3] !== 1) throw Error("Expected axis-aligned local proxies");
    const [w, h, d] = box.shape.size;
    const dx = Math.max(0, Math.abs(x) - w / 2),
      end = z + d / 2;
    if (end > 1e-7) lane = Math.min(lane, dx);
    standing = Math.min(standing, Math.hypot(dx, Math.min(0, end)));
    return { x, y, z, w, h, d };
  });
  expect(lane * 2).toBeGreaterThanOrEqual(throat - 1e-6);
  expect(standing).toBeGreaterThan(0.3);
  return boxes;
}

it("admits a body at every height but retains the rear wall and all six load-bearing shoes at every LOD", async () => {
  const { op, input, prepared, control } = await fixture(),
    c = prepared.construction;
  expect(c.attachments).toEqual([walkInMount()]);
  expect(c.supports).toHaveLength(6);
  const boxes = clearance(c, walkInDefaults.throat);
  const poses = new Map(c.parts.map((p) => [p.id, p.pose]));
  for (const level of levels) {
    const request = { prepared, token: input.token, budget, level };
    const built = witness(await op.build(request, control));
    expect(geometryDigest(witness(await op.build(structuredClone(request), control)))).toBe(
      geometryDigest(built),
    );
    const rows = draws(prepared, built),
      lod = c.lods[level];
    expect(new Set(rows.map((r) => r.part))).toEqual(new Set(lod?.exactParts));
    expect(new Set(lod?.ports)).toEqual(
      new Set([...c.attachments, ...c.supports].map((p) => p.id)),
    );
    expect(rows.filter((r) => r.part.endsWith(".glass"))).toHaveLength(6);
    // Aim down into an unmarked dark band on each slanted display.
    // Looking at the entire model catches an occluding fascia, flipped
    // display or accidentally merged identity, not just missing slots.
    const { step, lipRadius } = walkInLayout(walkInDefaults);
    const halfBoard = step * 0.5 * (1 - 0.25 * walkInDefaults.separation);
    const radial = (lipRadius + 0.65 * (walkInDefaults.radius - lipRadius)) * Math.cos(halfBoard);
    for (let i = 0; i < 6; i++) {
      const a = (i - 2.5) * step;
      const hit = axisHit(rows, Math.sin(a) * radial, -Math.cos(a) * radial, 1, 1);
      expect(hit?.part).toBe("walk-in-console.bay" + String(i) + ".glass");
      expect(hit?.appearance).toBe("star-wars:hand.finish.shadow");
    }
    for (const mesh of built.geometry)
      expect(bodyClearance(mesh.positions, mesh.indices)).toBeGreaterThan(0.3);
    for (const foot of c.supports) {
      const parent = poses.get(foot.part);
      if (!parent) throw Error("Orphaned foot");
      const [x, y, z] = composePoses(parent, foot.pose).position;
      expect(y).toBeCloseTo(0, 6);
      expect(Math.hypot(x, z)).toBeLessThan(0.82);
      expect(
        axisHit(
          rows.filter((r) => r.part === foot.part),
          x + 0.002,
          z - 0.003,
          1,
          -1,
        )?.height,
      ).toBeCloseTo(0, 6);
    }
    // Move along the entry first, then keep going into the opposite wall.
    // A visual hole with a hidden box, or deleting all contacts, both fail.
    for (const y of [0.095, 0.375, 0.48, 0.835, 0.96, 1.11]) {
      const x = 0.093;
      const wall = axisHit(rows, x, y, 2, 1);
      if (!wall) throw Error("No rear surface at " + String(y));
      expect(wall.height).toBeLessThan(-0.48);
      expect(
        boxes.some(
          (b) =>
            Math.abs(x - b.x) < b.w / 2 &&
            Math.abs(y - b.y) < b.h / 2 &&
            Math.abs(wall.height - b.z) <= b.d / 2 + 0.02,
        ),
      ).toBe(true);
    }
  }
}, 30000);

it("keeps the lane open with unrelated widths, rake, thickness and counts on either side of 180 degrees", () => {
  let step = 0;
  for (const panels of [4, 5, 6, 7, 8, 9, 10]) {
    for (const sweep of [160, 179, 180, 181, 195, 212, 218, 225, 228]) {
      const level = levels[step % 3] ?? 0;
      const p = walkInSettings(
        {
          panels,
          sweep,
          throat: step % 2 ? 1.22 : 1.02,
          shoe: 0.081,
          rake: step % 3 ? 0.055 : 0,
          radius: step % 2 ? 1.01 : 1.35,
          ledge: 0.106,
          lamps: (step & 1) === 0,
        },
        true,
      );
      const model = buildWalkInConsole(level, p);
      clearance(model.construction, p.throat);
      expect(model.construction.supports).toHaveLength(panels);
      let radial = 0;
      for (const m of model.meshes) {
        expect(bodyClearance(m.positions, m.indices)).toBeGreaterThan(0.3);
        for (let i = 0; i < m.positions.length; i += 3) {
          const y = m.positions[i + 1] ?? NaN;
          if (y < 0) throw Error("A shoe penetrates the deck");
          if (y === 0)
            radial = Math.max(radial, Math.hypot(m.positions[i] ?? NaN, m.positions[i + 2] ?? NaN));
        }
      }
      expect(radial).toBeGreaterThan(0.49);
      expect(radial).toBeLessThan(0.82);
      step++;
    }
  }
}, 30000);

it("exports a genuinely concave compound in the mirrored deck poses, independent of detail", () => {
  const meshes: GalleryMesh[] = [];
  for (const x of [-6.25, 6.25]) {
    const placement = { id: x < 0 ? "left" : "right", at: [x, 0.26, -2.45] as const, yaw: Math.PI };
    const placed = placeWalkInConsole(meshes, 0, placement);
    expect(placed.mount.id).toBe(placement.id + ".deck");
    expect(placed.deckPose.position).toEqual(placement.at);
    expect(placed.contact.length).toBe(placed.construction.colliders.length * 108);
    for (const level of [1, 2] as const)
      expect(placeWalkInConsole([], level, placement).contact).toEqual(placed.contact);
    // Inverse of the two actual yaw-π hosts. World -Z is the free aisle.
    const local = placed.contact.map((v, i) =>
      i % 3 === 1 ? v - 0.26 : i % 3 === 0 ? x - v : -2.45 - v,
    );
    expect(bodyClearance(local)).toBeGreaterThan(0.3);
  }
  const slots = meshes.flatMap((m) => m.surfaces?.map((s) => s.slot) ?? []);
  expect(new Set(slots).size).toBe(slots.length);
  const before = signature(meshes);
  const pose = { id: "third", at: [0, 0, 0] as const, yaw: 0 };
  for (const edits of [{ throat: 0.45 }, { panels: 5.5 }, { radius: NaN }, { style: 2 }])
    expect(() => placeWalkInConsole(meshes, 0, pose, edits)).toThrow();
  expect(signature(meshes)).toBe(before);
});

it("sends the same low-level presets through standalone and SDK gallery paths", async () => {
  const shapes = new Set<string>();
  for (const preset of card.presets) {
    const { lod, ...edits } = preset.values;
    expect(lod).toBe("near");
    const p = walkInSettings(edits);
    let previous = Infinity;
    for (const level of levels) {
      const local = buildWalkInConsole(level, p);
      const model = await card.build({ ...edits, lod: modes[level] });
      const hash = signature(model.meshes);
      expect(hash).toBe(signature(local.meshes));
      if (level === 0) shapes.add(hash);
      const triangles = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
    }
  }
  expect(shapes.size).toBe(3);
}, 30000);
