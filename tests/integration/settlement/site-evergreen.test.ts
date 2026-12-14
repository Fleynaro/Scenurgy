import { expect, it } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  materializeSitePlant,
  sitePartAtFace,
  solveSite,
  type SiteBatch,
  type SiteGeometry,
  type SitePlant,
  type SiteRequest,
} from "@scenurgy/settlement-pack";
import {
  evergreenSitePack,
  installSiteProviders,
  riparianSitePack,
  siteFrame,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { fitFrontierBlocks, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  frontierHeaderBytes,
  frontierPacketBytes,
  frontierReply,
  geometryBytes,
} from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { fingerprint } from "./wet-rim";

const edition = "woodland/v2";
const stop = new AbortController().signal;
const stand = { at: [-33, 12] as const, seed: 50103, radius: 1.18, height: 4.2 };

/** @param edge - One side of the visible envelope, bottom to top in radii.
 * @returns Distinct outward lobes with a subsequent recession of at least
 * 5% of the full reserved diameter. Count a plateau or small ripple only once. */
function lobes(edge: number[]) {
  let extreme = 0,
    rising = false,
    n = 0;
  for (const width of edge) {
    if (rising) {
      extreme = Math.max(extreme, width);
      if (extreme - width < 0.1) continue;
      n++;
    } else {
      extreme = Math.min(extreme, width);
      if (width - extreme < 0.1) continue;
    }
    // A long monotone taper counts only once. Require a new ascent
    // before the next descent can qualify as a separate silhouette lobe.
    extreme = width;
    rising = !rising;
  }
  return n;
}

/** @param b - Opaque indexed leaf triangles only, no trunk or branch labels.
 * @param p - Planted dimensions in metres. @param yaw - Independent view angle.
 * @returns Outward lobes from an orthographic silhouette. Intersect the
 * actual projected triangle edges with horizontal lines, not just the tips:
 * a branch hidden behind a skirt cannot improve this measurement. */
function profile(b: SiteBatch, p: SitePlant, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const xs = Array.from(
    b.indices,
    (i) => (Number(b.positions[3 * i]) * c + Number(b.positions[3 * i + 2]) * s) / p.radius,
  );
  const ys = Array.from(b.indices, (i) => Number(b.positions[3 * i + 1]) / p.height);
  const left: number[] = [],
    right: number[] = [];
  for (let row = 40; row <= 168; row++) {
    const y = row / 200;
    let low = 0,
      high = 0,
      centre = false;
    for (let i = 0; i < xs.length; i += 3) {
      let min = Infinity,
        max = -Infinity;
      for (let j = 0; j < 3; j++) {
        const u = i + j,
          v = i + ((j + 1) % 3);
        const a = Number(ys[u]),
          h = Number(ys[v]);
        if (a < y === h < y) continue;
        const x = Number(xs[u]) + ((y - a) / (h - a)) * (Number(xs[v]) - Number(xs[u]));
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
      low = Math.min(min, low);
      high = Math.max(max, high);
      if (min <= 0 && max >= 0) centre = true;
    }
    if (!centre && y >= 0.36 && y <= 0.8) throw Error("Uncovered central stem");
    left.push(-low);
    right.push(high);
  }
  return lobes(left) + lobes(right);
}

it("does not reward a single smooth conical taper for each step of its descent", () => {
  expect(lobes([0, 1, 0.85, 0.6, 0.45, 0.25, 0])).toBe(1);
  expect(lobes([0, 1, 0.95, 0.96, 0.5, 0.76, 0])).toBe(2);
});

/** @param p - Measured crown. @param g - Independent display geometry.
 * @returns Fraction of upper stem cuts that hit bark before any leaf.
 * A silhouette-only test misses a sparse core: a bough may be several
 * metres behind a long exposed trunk. These optical probes use the far
 * triangles directly; only near geometry can issue a native receipt. */
function barkVisible(p: SitePlant, g: SiteGeometry) {
  const cuts = g.batches.map((b) => ({
    slot: b.material,
    xyz: Array.from(b.indices, (i) => Vector3.FromArray(b.positions, 3 * i)),
  }));
  let seen = 0,
    total = 0;
  // Offset the azimuths off triangle boundaries and use cuts from 38%
  // through 81.2% of the tree. Bare roots and the very tip are expected.
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * (i + 0.37)) / 12;
    const x = Math.sin(a),
      z = Math.cos(a);
    for (let j = 0; j < 19; j++) {
      const ray = new Ray(
        new Vector3(x * 2 * p.radius, (0.38 + 0.024 * j) * p.height, z * 2 * p.radius),
        new Vector3(-x, 0, -z),
        4 * p.radius,
      );
      let wood = Infinity,
        leaf = Infinity;
      for (const { slot, xyz } of cuts) {
        for (let k = 0; k < xyz.length; k += 3) {
          const a = xyz[k],
            b = xyz[k + 1],
            c = xyz[k + 2];
          if (!a || !b || !c) throw Error("Bad crown index");
          const hit = ray.intersectsTriangle(a, b, c);
          if (!hit) continue;
          if (slot === "wood") wood = Math.min(wood, hit.distance);
          if (slot === "leaf") leaf = Math.min(leaf, hit.distance);
        }
      }
      if (!Number.isFinite(wood)) throw Error("Missing central stem");
      if (wood < leaf) seen++;
      total++;
    }
  }
  return seen / total;
}

it.each(["spruce", "fir"] as const)(
  "exposes real %s branch notches, not floating stars or painted bands",
  (form) => {
    // The second cohort is a tall, narrow tree like the player's valley.
    // Last two seeds and dimensions are independent of the old asset review.
    for (const sample of [
      stand,
      { ...stand, seed: 725791, height: 8.4, radius: 1.31 },
      { ...stand, seed: 1356953, height: 5.62, radius: 1.15 },
      { ...stand, seed: 385412674, height: 7.25, radius: 1.54 },
      { ...stand, seed: 844640823, height: 7.91, radius: 0.92 },
      { ...stand, seed: 0xfffff323, height: 2.74, radius: 1.46 },
    ]) {
      const p = { ...sample, form };
      const read = (g: SiteGeometry) => {
        const leaves = g.batches.find((b) => b.material === "leaf");
        if (!leaves) throw Error("No visible crown");
        return [0, 1, 2, 3].map((k) => profile(leaves, p, (k * Math.PI) / 4));
      };
      const previous = read(materializeSitePlant(p, 1));
      const fresh = read(materializeSitePlant(p, 1, edition));
      const visible = barkVisible(p, materializeSitePlant(p, 2, edition));
      expect(visible).toBe(0);
      expect(fresh.filter((v) => v >= 4).length).toBeGreaterThanOrEqual(3);
      expect(fresh.reduce((a, b) => a + b)).toBeGreaterThan(previous.reduce((a, b) => a + b));
    }
  },
);

/** @param xyz - One indexed primary spray expanded into wound triangles.
 * @param height - Tree height in metres. The notch count alone rewarded
 * thin paper fins on tall trees. Close every oriented edge and integrate
 * actual thickness, independent of colour, lighting and camera direction. */
function checkMass(xyz: number[], height: number) {
  const open = new Set<string>();
  let sixV = 0,
    reach = 0;
  for (let i = 0; i < xyz.length; i += 9) {
    for (let j = 0; j < 3; j++) {
      const a = i + j * 3,
        b = i + ((j + 1) % 3) * 3;
      const from = xyz.slice(a, a + 3).join(","),
        to = xyz.slice(b, b + 3).join(",");
      if (!open.delete(to + ";" + from)) open.add(from + ";" + to);
      reach = Math.max(reach, Math.hypot(Number(xyz[a]), Number(xyz[a + 2])));
    }
    // Oriented tetrahedron volume with the origin. Internal faces
    // cancel; inward winding produces the wrong sign.
    const term = (a: number, b: number, c: number) =>
      Number(xyz[i + a]) *
      (Number(xyz[i + 3 + b]) * Number(xyz[i + 6 + c]) -
        Number(xyz[i + 3 + c]) * Number(xyz[i + 6 + b]));
    sixV += term(0, 1, 2) + term(1, 2, 0) + term(2, 0, 1);
  }
  if (open.size || !(sixV > 6 * 0.02 * reach * reach * height))
    throw Error("Open or thin crown: less than 2% tree height averaged over one reach squared");
}

it.each(["spruce", "fir"] as const)(
  "keeps all %s tiers rooted, attributed and below the earlier byte ceiling",
  (form) => {
    for (const sample of [
      stand,
      { at: [-(2 ** 35), -(2 ** 35)] as const, seed: 0xffffffff, height: 24, radius: 6 },
      { ...stand, seed: 0, height: 0.1, radius: 0.0579 },
      { ...stand, seed: 844640823, height: 7.91, radius: 0.92 },
    ]) {
      const p = { ...sample, form };
      let finer: Map<string, number[]> | undefined;
      for (const tier of [0, 1, 2] as const) {
        const g = materializeSitePlant(p, tier, edition);
        const old = materializeSitePlant(p, tier);
        expect(fingerprint(materializeSitePlant(p, tier, edition))).toBe(fingerprint(g));
        expect(fingerprint(materializeSitePlant(p, tier, "woodland/v1"))).toBe(fingerprint(old));
        expect(geometryBytes(g.batches)).toBeLessThan(geometryBytes(old.batches));
        // The signed writer reserves longer field headers and 32-bit
        // indices even when these isolated results fit Uint16. Include
        // the longest legal signed station when testing that ceiling.
        const reserved = (m: SiteGeometry) =>
          geometryBytes(m.batches) +
          m.batches.reduce(
            (n, b) =>
              n + 40 * b.parts.length + (4 - b.indices.BYTES_PER_ELEMENT) * b.indices.length,
            0,
          );
        expect(reserved(g)).toBeLessThanOrEqual(reserved(old));
        expect(g.batches.map((b) => b.material)).toEqual(["wood", "leaf"]);
        expect(g.batches[0]).toEqual(old.batches[0]);
        const names = new Map<string, number[]>();
        const prefix = ["plant", ...p.at, form, ""].join(":");
        let faces = 0;
        for (const b of g.batches) {
          const lighting = new Map<string, string>();
          for (let i = 0; i < b.positions.length; i += 3) {
            if (b.material === "leaf") {
              const key = b.positions.subarray(i, i + 3).join();
              const j = (i / 3) * 4;
              const shade =
                b.normals.subarray(i, i + 3).join() + ":" + b.colors.subarray(j, j + 4).join();
              if (lighting.has(key) && lighting.get(key) !== shade)
                throw Error("Split leaf shading");
              lighting.set(key, shade);
            }
            const radius = Math.hypot(Number(b.positions[i]), Number(b.positions[i + 2]));
            const y = Number(b.positions[i + 1]);
            if (Math.abs(Math.hypot(...b.normals.subarray(i, i + 3)) - 1) > 1e-5)
              throw Error("Invalid crown normal");
            if (
              !(
                radius <= p.radius + 1e-5 &&
                y <= p.height + 1e-5 &&
                (b.material !== "leaf" || y > 0)
              )
            )
              throw Error("Plant escaped reservation");
          }
          for (let i = 0; i < b.indices.length / 3; i++) {
            const r = sitePartAtFace(b, i);
            if (!r || r.owner !== null || !r.part.startsWith(prefix))
              throw Error("Detached optical label");
            const samples = names.get(r.part) ?? [];
            const vertex = (k: number) => 3 * Number(b.indices[3 * i + k]);
            const delta = (k: number, axis: number) =>
              Number(b.positions[vertex(k) + axis]) - Number(b.positions[vertex(0) + axis]);
            const cross = (u: number, v: number) =>
              delta(1, u) * delta(2, v) - delta(2, u) * delta(1, v);
            if (!(Math.hypot(cross(1, 2), cross(2, 0), cross(0, 1)) > 1e-10))
              throw Error("Collapsed foliage facet");
            if (r.part.includes(":spray."))
              for (let j = 0; j < 3; j++)
                samples.push(...b.positions.subarray(vertex(j), vertex(j) + 3));
            names.set(r.part, samples);
            faces++;
          }
        }
        expect(faces).toBe([648, 132, 66][tier]);
        expect(g.batches.reduce((n, b) => n + b.positions.length / 3, 0)).toBe(
          [1492, 304, 152][tier],
        );
        expect(names.size).toBe([95, 18, 9][tier]);
        for (const [id, points] of names) {
          if (/:spray\.\d+$/.test(id)) checkMass(points, p.height);
        }
        // A surviving spray must occupy the exact same triangles. The bole
        // and continuous leader change tessellation but retain their labels.
        if (finer) for (const [id, points] of names) expect(finer.get(id)).toEqual(points);
        finer = names;
      }
    }
  },
);

it("keeps the tapered trunk as the only native blocker under an optically occluding bough", async () => {
  const p = { ...stand, form: "spruce" as const };
  const g = materializeSitePlant(p, 1, edition);
  const read = await readSiteSurfaces(g, { size: 1, cellSize: 2 * p.radius, placed: [] }, stop);
  if (!read) throw Error("Incomplete native tree");
  expect(read.inspect([0.01, 6, 0], [0, -1, 0], 8)?.part).toBe("plant:-33:12:spruce:leader");
  expect(read.inspect([0.8, 6, 0], [0, -1, 0], 8)?.part).toContain(":spray.");
  // At that radial offset the highest shoot is absent. A capsule or
  // reservation-sized optical proxy would return an invented hit.
  expect(read.inspect([0.8, 4, 2], [0, 0, -1], 4)).toBeNull();
  const owner = parseDurableId("probe:spruce", "");
  await withNativeContacts(
    {
      frame: siteFrame,
      covered: { min: [-10, -10, -10], max: [10, 10, 10] },
      bodies: read.contacts.map((contact) => ({ owner, contact })),
      profile: { radius: 0.28, height: 1.72, maxDistance: 12, endpointError: 0.00001 },
    },
    (q) => {
      expect(q.ray([0, 0.35, 2], [0, 0.35, -2]).kind).toBe("Hit");
      expect(q.ray([0.8, 6, 0], [0.8, -2, 0]).kind).toBe("Miss");
    },
  );
});

it("requires an explicit new installation and changes only conifer leaves on survey and signed blocks", async () => {
  const old = await installSiteProviders([riparianSitePack]);
  const fresh = await installSiteProviders([evergreenSitePack]);
  expect(fresh.metadata.lock).not.toBe(old.metadata.lock);
  await expect(installSiteProviders([riparianSitePack, evergreenSitePack])).rejects.toThrow();
  const field = evergreenSitePack.landscape;
  if (!field) throw Error("No vegetation contract");
  // Do not fall through to v1 just because a release number is unfamiliar.
  const invalid = { ...field };
  Reflect.set(invalid, "finish", "woodland/unknown");
  await expect(
    installSiteProviders([{ ...evergreenSitePack, landscape: invalid }]),
  ).rejects.toThrow();
  for (const form of ["oak", "birch", "shrub", "tuft"] as const) {
    const p = { ...stand, form };
    for (const tier of [0, 1, 2] as const)
      expect(fingerprint(materializeSitePlant(p, tier, edition))).toBe(
        fingerprint(materializeSitePlant(p, tier)),
      );
  }

  const request: SiteRequest = {
    size: 14,
    seed: 717629,
    cellSize: 2.75,
    relief: 18,
    vegetation: 0.84,
    style: { period: 0.6, hue: 26, richness: 0.4 },
    rivers: 0,
    lakes: 0,
    links: [],
    samples: [],
    items: [],
  };
  const retained = solveSite(request, { stock: old.stock });
  const issued = solveSite(request, { stock: fresh.stock });
  if (retained.kind !== "Witness" || issued.kind !== "Witness") throw Error("Rejected crop");
  expect(issued.plan).toEqual(retained.plan);
  // Keep the original woodland half of a 3 MiB block. Neither extra
  // sprig labels nor native readback may spend the other providers’ half.
  const halfBlock = 1536 * 1024;
  const draws = (stock: typeof old.stock) => {
    const p = retained.plan;
    const frontier = planSiteFrontier(request, p, stock);
    if (frontier.kind !== "Planned") throw Error(frontier.detail);
    // An all-dry dense crop stresses the same 8×8 signed ownership and
    // protocol budget as the old comparator without relying on a sparse biome.
    const dense = {
      ...frontier,
      sample: () => ({
        water: false,
        road: false,
        bridge: false,
        vegetation: 1,
        rock: 0,
        y: 1,
        excluded: false,
      }),
    };
    const cell = [33558982, 93321] as const;
    const [packet] = fitFrontierBlocks(dense, [cell], halfBlock - frontierHeaderBytes, stop) ?? [];
    if (!packet) throw Error("Oversized signed construction");
    const signed = frontierReply(packet, dense, cell, halfBlock).geometry;
    if (!signed) throw Error("Missing signed trees");
    return [
      buildSiteGeometry(p, "near", 0, p.size, undefined, stock),
      buildSiteGeometry(p, "far", 0, p.size, undefined, stock),
      signed,
    ] as const;
  };
  const original = draws(old.stock),
    next = draws(fresh.stock);
  const rigid = (g: SiteGeometry) =>
    fingerprint({ ...g, batches: g.batches.filter((b) => b.material !== "leaf") });
  for (const i of [0, 1, 2] as const) {
    const mesh = next[i],
      baseline = original[i];
    expect(rigid(mesh)).toBe(rigid(baseline));
    expect(geometryBytes(mesh.batches)).toBeLessThan(geometryBytes(baseline.batches));
    expect(mesh.batches.some((b) => b.parts.some((r) => r.part.includes(":spray.")))).toBe(true);
  }
  const block = next[2];
  const native = await readSiteSurfaces(
    block,
    { size: 8, cellSize: request.cellSize, placed: [] },
    stop,
  );
  if (!native) throw Error("Missing signed support");
  const bytes = native.contacts.reduce(
    (n, b) => n + b.indices.byteLength + b.positions.byteLength,
    0,
  );
  expect(frontierPacketBytes(block) + bytes).toBeLessThanOrEqual(halfBlock);
});

// Reuse the original basin-edition survey. A profile is a construction
// contract, not a mutable viewer option or a hint for the next installer.
it.each([
  { pack: evergreenSitePack, wrong: riparianSitePack },
  { pack: riparianSitePack, wrong: evergreenSitePack },
])("recovers $pack.version on its own lock and rejects substitution", async ({ pack, wrong }) => {
  const installation = await installSiteProviders([pack]);
  const root = {
    world: parseDurableId("valley:earth", ""),
    timeline: parseDurableId("valley:root", ""),
    catalog: installation.metadata.lock,
    seed: parseWorldSeed(712583),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const writer = new WorldJournal(root);
  const host = await siteGeneration(writer, undefined, { installation });
  const command = siteDraft(root, {
    size: 16,
    cellSize: 3,
    style: { period: 0.34, hue: 75, richness: 0.52 },
    relief: 14,
    vegetation: 0.86,
    rivers: 1,
    lakes: 1,
    items: [{ id: "camp", form: "tent" }],
    links: [],
    samples: [],
  });
  const decision = await host.handle(canonicalJson(command), stop);
  if (decision.kind !== "Committed") throw Error(JSON.stringify(decision));
  const cold = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));
  const copy = await installSiteProviders([pack]);
  const digest = async (journal: WorldJournal, kit: typeof copy) => {
    const { plan } = await restoreSite(journal, undefined, kit);
    return (["near", "far"] as const).map((tier) =>
      fingerprint(buildSiteGeometry(plan, tier, 0, plan.size, undefined, kit.stock)),
    );
  };
  expect(await digest(cold, copy)).toEqual(await digest(writer, installation));
  await expect(restoreSite(cold, undefined, await installSiteProviders([wrong]))).rejects.toThrow(
    "Unsupported site edition",
  );
});
