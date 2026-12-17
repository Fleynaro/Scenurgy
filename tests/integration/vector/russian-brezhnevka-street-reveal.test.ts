import { createHash } from "node:crypto";
import {
  LIMITS,
  openVectorGeneration,
  type Instance,
  type ProjectedMesh,
} from "@scenurgy/generation-pack";
import { it, expect } from "vitest";
// eslint-disable-next-line no-restricted-imports -- Match the real supplier seed instead of maintaining a duplicate hash.
import { dice } from "../../../asset-packs/generation/core/geometry";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { brezhnevkaCards as stock, buildBrezhnevkaStreet } from "@scenurgy/russia-pack/urban";

type V = readonly [number, number, number];
type Face = { id: string; kind: string; follow: V[]; finish: string; channels: readonly number[] };
const added = /\.wall\.street\./;
const eligible = /^section\d+\.front\.(?:left|right)\d+\.floor[12]\.wall\.street\./;

/** Capture each actual corner in draw order, including material/UV/vertex data.
 * Byte offsets of ranges may shift when the same mesh batch gains eight faces. */
function faces(meshes: readonly ProjectedMesh[]) {
  const result: Face[] = [];
  for (const mesh of meshes) {
    const { indices, positions, normals, colors, surfaceMap, surfaces, ...material } = mesh;
    const { uv, ...mapping } = surfaceMap ?? {};
    const finish = JSON.stringify([material, mapping]);
    for (const r of surfaces ?? []) {
      const follow: V[] = [],
        channels: number[] = [];
      const { firstIndex, indexCount, ...attributes } = r;
      for (let k = firstIndex; k < firstIndex + indexCount; k++) {
        const i = Number(indices[k]),
          n = i * 3;
        follow.push([Number(positions[n]), Number(positions[n + 1]), Number(positions[n + 2])]);
        if (normals)
          channels.push(Number(normals[n]), Number(normals[n + 1]), Number(normals[n + 2]));
        if (colors) for (let d = 0; d < 4; d++) channels.push(Number(colors[4 * i + d]));
        if (uv) channels.push(Number(uv[2 * i]), Number(uv[2 * i + 1]));
      }
      result.push({
        id: r.part,
        kind: r.partType ?? "",
        follow,
        channels,
        finish: finish + JSON.stringify(attributes),
      });
    }
  }
  return result;
}
const digest = (f: readonly Face[]) => createHash("sha256").update(JSON.stringify(f)).digest("hex");
function envelope(f: readonly Face[]) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const p of f)
    for (const v of p.follow)
      for (const n of [0, 1, 2] as const) {
        min[n] = Math.min(Number(min[n]), v[n]);
        max[n] = Math.max(Number(max[n]), v[n]);
      }
  return { min, max };
}
function bytes(meshes: readonly ProjectedMesh[]) {
  const list = new Set<ArrayBufferLike>();
  function tick(v: unknown) {
    if (ArrayBuffer.isView(v)) list.add(v.buffer);
    else if (v && typeof v === "object") for (const x of Object.values(v)) tick(x);
  }
  tick(meshes);
  return [...list].reduce((n, b) => n + b.byteLength, 0);
}
function cast(f: readonly Face[], x: number, y: number) {
  let best = -Infinity;
  for (const { follow: p } of f)
    for (let k = 0; k < p.length; k += 3) {
      const A = p[k],
        B = p[k + 1],
        C = p[k + 2];
      if (!A || !B || !C) continue;
      const [ax, ay, az] = A,
        ux = B[0] - ax,
        uy = B[1] - ay,
        uz = B[2] - az,
        vx = C[0] - ax,
        vy = C[1] - ay,
        vz = C[2] - az;
      const det = ux * vy - uy * vx;
      if (Math.abs(det) < 0.00001) continue;
      const u = ((x - ax) * vy - (y - ay) * vx) / det,
        v = (ux * (y - ay) - uy * (x - ax)) / det;
      if (u >= -0.00001 && v >= -0.00001 && u + v <= 1.00001)
        best = Math.max(best, az + u * uz + v * vz);
    }
  return best;
}
/** Transform XZ using the same +Z front chart as native world instances. */
function point(item: Instance, p: V, toLocal = false): V {
  const c = Math.cos(item.yaw),
    s = Math.sin(item.yaw),
    [x, y, z] = p;
  if (toLocal) {
    const u = x - item.at.x,
      v = z - item.at.z;
    return [u * c - v * s, y - item.at.y, u * s + v * c];
  }
  return [item.at.x + x * c + z * s, item.at.y + y, item.at.z - x * s + z * c];
}

/** Closest indexed face along a short camera ray, in global double precision.
 * This is a geometric framing witness, not a rendered image. */
function view(items: readonly Instance[], eye: V, end: V) {
  let best = 1.011,
    part = "",
    owner = "";
  for (const i of items) {
    const o = point(i, eye, true),
      q = point(i, end, true),
      d = q.map((v, k) => v - Number(o[k]));
    const [dx, dy, dz] = d.map(Number) as [number, number, number];
    for (const m of i.meshes) {
      const { indices, positions: p } = m;
      for (let k = 0; k < indices.length; k += 3) {
        const a = 3 * Number(indices[k]),
          b = 3 * Number(indices[k + 1]),
          c = 3 * Number(indices[k + 2]);
        const [ax, ay, az] = [Number(p[a]), Number(p[a + 1]), Number(p[a + 2])];
        const ux = Number(p[b]) - ax,
          uy = Number(p[b + 1]) - ay,
          uz = Number(p[b + 2]) - az;
        const vx = Number(p[c]) - ax,
          vy = Number(p[c + 1]) - ay,
          vz = Number(p[c + 2]) - az;
        const hx = dy * vz - dz * vy,
          hy = dz * vx - dx * vz,
          hz = dx * vy - dy * vx,
          det = ux * hx + uy * hy + uz * hz;
        if (Math.abs(det) < 1e-10) continue;
        const x = o[0] - ax,
          y = o[1] - ay,
          z = o[2] - az;
        const u = (x * hx + y * hy + z * hz) / det;
        if (u < 0 || u > 1) continue;
        const gx = y * uz - z * uy,
          gy = z * ux - x * uz,
          gz = x * uy - y * ux;
        const v = (dx * gx + dy * gy + dz * gz) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (vx * gx + vy * gy + vz * gz) / det;
        if (!(t > 0 && t < best)) continue;
        best = t;
        part =
          m.surfaces?.find((r) => r.firstIndex <= k && r.firstIndex + r.indexCount > k)?.part ??
          m.part;
        owner = i.id;
      }
    }
  }
  return { owner, part, t: best };
}

it("retains complete native Far envelope and real sealed reveals with bounded per-page cost", async () => {
  const fixtures = [
    { seed: 101, key: [-3, -1, "e", 1], supplier: 70351, section: 1 },
    { seed: 176, key: [-1, 1, "s", 1], supplier: 88943, section: 2 },
  ] as const;
  for (const pick of fixtures) {
    const map = russiaWorldExamples.find((r) => r.map.seed === pick.seed)?.map;
    if (!map) throw Error("missing map");
    const p = await openVectorGeneration(map, { brezhnevkaStreetRelief: false }).page({ page: { x: -1, z: 0 }, lod: 0 });
    expect(p.issues).toEqual([]);
    const id = JSON.stringify(["streets", "~auto:0:0:region", "parcel", ...pick.key]);
    const home = p.instances.find((i) => i.id === id);
    if (!home?.params) throw Error("missing exact installed recipe");
    const proof = await buildBrezhnevkaStreet(home.params, pick.supplier);
    const original = await stock[0]?.build({ ...home.params, lod: "far", seed: pick.supplier });
    if (!original) throw Error("missing original inspection card");
    const a = faces(home.meshes),
      b = faces(proof.meshes);
    const additions = b.filter((row) => added.test(row.id));
    const keys = [...new Set(additions.map((r) => r.id.replace(/\.wall\.street\..+$/, "")))];
    expect(keys.length).toBeGreaterThan(0);
    expect(additions.every((r) => eligible.test(r.id) && r.kind === "russia:ExteriorWall")).toBe(
      true,
    );
    expect(envelope(a)).toEqual(envelope(b));
    const other = (rows: Face[]) =>
      rows
        .filter(
          (r) =>
            !keys.some(
              (site) =>
                r.id === site + ".wall" ||
                r.id.startsWith(site + ".wall.street.") ||
                r.id.startsWith(site + ".window."),
            ),
        )
        .sort((a, b) => a.id.localeCompare(b.id));
    expect(digest(other(b))).toEqual(digest(other(a)));
    for (const key of keys) {
      const part = key + ".window.pane";
      const original = a.filter((r) => r.id === part),
        pane = b.filter((r) => r.id === part);
      const rails = b.filter((r) => r.id.startsWith(key + ".wall.street."));
      expect(pane).toHaveLength(1);
      expect(rails.map((m) => m.id.split(".").pop()).sort()).toEqual([
        "head",
        "jamb-1",
        "jamb1",
        "sill",
        "surround",
        "surround",
        "surround",
        "surround",
      ]);
      const rect = envelope(pane),
        old = envelope(original),
        adjacent = envelope(rails);
      const sill = rails.find((p) => p.id.endsWith(".sill")),
        head = rails.find((p) => p.id.endsWith(".head"));
      if (!sill || !head) throw Error("unclosed sill/head");
      expect(Number(adjacent.max[2]) - Number(rect.min[2])).toBeCloseTo(
        Number(home.params.reveal),
        5,
      );
      expect(Number(old.max[2]) - Number(rect.min[2])).toBeCloseTo(
        Number(home.params.reveal) + 0.012,
        5,
      );
      expect(rect.min.slice(0, 2)).toEqual(old.min.slice(0, 2));
      expect(rect.max.slice(0, 2)).toEqual(old.max.slice(0, 2));
      // The local visual cut preserves the same procedural glass, hit ID,
      // tint and optical room; it does not manufacture a different material.
      expect(pane[0]?.finish).toEqual(original[0]?.finish);
      expect(pane[0]?.channels).toEqual(original[0]?.channels);
      const x = (Number(rect.min[0]) + Number(rect.max[0])) / 2,
        y = (Number(rect.min[1]) + Number(rect.max[1])) / 2;
      const skin = b.filter((r) => r.id.startsWith(key + ".wall"));
      const glass = cast(pane, x, y),
        roof = cast(skin, x, Number(rect.max[1]) + 0.015);
      expect(roof - glass).toBeCloseTo(Number(home.params.reveal), 5);
      expect(glass - cast(skin, x, y)).toBeCloseTo(0.035, 5);
      for (const piece of rails.filter((p) => !p.id.endsWith(".surround"))) {
        const ext = envelope([piece]);
        expect(ext.min[2]).toBeCloseTo(Number(rect.min[2]), 5);
        expect(ext.max[2]).toBeCloseTo(Number(adjacent.max[2]), 5);
      }
    }
    // The actual nearby World geometry must leave at least one unobstructed
    // oblique sightline to the same selected window in both A/B presentations.
    const key = keys.find((k) => k.endsWith("left1.floor1"));
    if (!key) throw Error("missing nominated glass");
    const part = key + ".window.pane",
      bounds = envelope(b.filter((p) => p.id === part));
    const target: V = [
      Number(bounds.min[0]) + 0.31 * (Number(bounds.max[0]) - Number(bounds.min[0])),
      (Number(bounds.min[1]) + Number(bounds.max[1])) / 2,
      Number(bounds.min[2]),
    ];
    const items = p.instances.map((i) => (i.id === home.id ? { ...i, meshes: proof.meshes } : i));
    const aBound = envelope(a.filter((f) => f.id === part));
    const oldCenter: V = [target[0], target[1], Number(aBound.min[2])];
    const probes = [
      [-6, 7, 0.65],
      [-4.5, 8, 1.3],
      [6.5, 9, 1.1],
      [12, 16, 3],
    ] as const;
    const cameras = probes
      .map(([x, z, y]) => {
        const eye = point(home, [target[0] + x, target[1] + y, target[2] + z]);
        const aim = point(home, target);
        return {
          eye,
          aim,
          old: view(p.instances, eye, point(home, oldCenter)),
          new: view(items, eye, aim),
        };
      })
      .filter(
        (c) =>
          c.old.owner === home.id &&
          c.old.part === part &&
          c.new.owner === home.id &&
          c.new.part === part,
      );
    expect(cameras.length).toBeGreaterThan(0);

    const oldT = home.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    const newT = proof.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    expect(digest(faces(original.meshes))).toEqual(digest(a));
    const delta = bytes(proof.meshes) - bytes(original.meshes),
      all = bytes(p.instances.flatMap((i) => i.meshes));
    expect(newT - oldT).toBe(16 * keys.length);
    expect(keys.length).toBeLessThanOrEqual(12);
    expect(delta).toBeLessThan(80000);
    expect(all + delta).toBeLessThan(LIMITS.pageBytes);
  }
}, 60000);

it("preserves closed side and loggia stock and refuses the wider unbounded frontage", async () => {
  const supplier = 60239;
  const card = stock[0];
  if (!card) throw Error("Missing normal Brezhnevka stock");
  const recipes = [
    {
      sections: 1,
      bays: 2,
      floors: 6,
      firstFloor: 1,
      frontRate: 1,
      stride: 1,
      phase: 0,
      run: 1,
      glazing: 1,
      endLights: 0,
      roof: "gable",
    },
    { sections: 4, bays: 4, floors: 4, endLights: 0, roof: "flat", frontRate: 0 },
  ] as const;
  for (const pins of recipes) {
    const normal = await card.build({ ...pins, seed: supplier, lod: "far" });
    const experiment = await buildBrezhnevkaStreet(pins, supplier);
    const stockFaces = faces(normal.meshes);
    expect(
      stockFaces.some((f) => f.id.includes(".east.") && f.kind === "russia:ExteriorWall"),
    ).toBe(true);
    if (pins.sections === 1)
      expect(stockFaces.some((f) => f.id.endsWith(".floor1.loggia.screen"))).toBe(true);
    const extra = faces(experiment.meshes);
    expect(extra.some((p) => added.test(p.id))).toBe(false);
    expect(digest(extra)).toBe(digest(stockFaces));
  }
}, 30_000);

/** @param mapSeed - Actual World root seed. @param h - Native main lot stock.
 * @returns The same supplier seed as the regional resolver for this main lot.
 * Geometry equality is required before using this reconstruction in the budget. */
function supplierFor(mapSeed: number, h: Instance) {
  const cohort = Math.floor(dice(mapSeed, h.id + ":supplier") * 9);
  const key = Math.floor(
    dice(mapSeed, String(h.source) + ":apartment:" + String(cohort)) * 0x7fffffff,
  );
  return 1 + Math.floor(dice(key, "building-variation") * 99999);
}

/** @param meshes - Current native draw batches. @returns Geometry byte fingerprint. */
function geometry(meshes: readonly ProjectedMesh[]) {
  const hash = createHash("sha256");
  for (const m of meshes)
    for (const a of [m.positions, m.indices])
      hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  return hash.digest("hex");
}

it("keeps all newly eligible buildings below actual signed page and resident budgets", async () => {
  const defaults = stock[0];
  if (!defaults) throw Error("Missing normal Brezhnevka stock");
  const selectors = [
    {
      name: "Seeded market town",
      pages: [
        { x: 0, z: 0 },
        { x: -1, z: 0 },
      ],
    },
    {
      name: "Seeded panel estates",
      pages: [
        { x: -1, z: 0 },
        { x: -1, z: -1 },
        { x: 0, z: 0 },
      ],
    },
    {
      name: "Russian city · River town",
      pages: [
        { x: -1, z: 0 },
        { x: 0, z: 0 },
      ],
    },
    {
      name: "Capital avenue",
      pages: [
        { x: 0, z: 0 },
        { x: -1, z: 0 },
        { x: 1, z: 0 },
        { x: 0, z: 1 },
      ],
    },
    {
      name: "Metropolitan sports esplanade",
      pages: [
        { x: 0, z: 0 },
        { x: 0, z: -1 },
      ],
    },
  ] as const;
  let peak = 0,
    maxDelta = 0,
    proven = 0,
    positivePages = 0,
    completed = 0;
  for (const sample of selectors) {
    const map = russiaWorldExamples.find((x) => x.name.endsWith(sample.name))?.map;
    if (!map) throw Error("Missing prepared native city " + sample.name);
    const world = openVectorGeneration(map, { brezhnevkaStreetRelief: false });
    let used = 0;
    for (const page of sample.pages) {
      const packet = await world.page({ page, lod: 0 });
      expect(packet.issues).toEqual([]);
      const instances = [] as Instance[];
      let qualified = 0,
        before = 0;
      for (const h of packet.instances) {
        // This prototype is never used for authored pins, non-lot courts,
        // other providers, or another native projection.
        if (
          h.providerId !== "russia.brezhnevka" ||
          !h.params ||
          !h.source ||
          !/^\["streets","[^"]+","parcel",[-\d]+,[-\d]+,"[nesw]",\d+\]$/.test(h.id)
        ) {
          instances.push(h);
          continue;
        }
        const seed = supplierFor(map.seed, h);
        const exact = await defaults.build({ ...h.params, seed, lod: "far" });
        const candidate = await buildBrezhnevkaStreet(h.params, seed);
        expect(geometry(exact.meshes)).toBe(geometry(h.meshes));
        const inc = bytes(candidate.meshes) - bytes(exact.meshes);
        expect(inc).toBeGreaterThanOrEqual(0);
        expect(inc).toBeLessThanOrEqual(12 * 1400);
        instances.push({ ...h, meshes: candidate.meshes });
        qualified += Number(inc > 0);
        proven += Number(inc > 0);
        maxDelta = Math.max(maxDelta, inc);
        before += inc;
      }
      // This matches the page authority's transfer backing accounting:
      // shared buffers are counted once. Resolve/packet selection is unchanged.
      const backing = bytes(instances.flatMap((i) => i.meshes));
      expect(backing).toBeLessThan(LIMITS.pageBytes);
      used += backing;
      peak = Math.max(peak, backing);
      completed++;
      positivePages += Number(qualified > 0);
      console.log(
        "BUDGET",
        JSON.stringify({ sample: sample.name, page, qualified, backing, delta: before }),
      );
    }
    expect(used).toBeLessThan(LIMITS.residentBytes);
  }
  expect(completed).toBeGreaterThanOrEqual(12);
  expect(positivePages).toBeGreaterThanOrEqual(3);
  expect(proven).toBeGreaterThanOrEqual(5);
  console.log("BUDGET_TOTAL", JSON.stringify({ completed, positivePages, proven, peak, maxDelta }));
}, 110_000);
