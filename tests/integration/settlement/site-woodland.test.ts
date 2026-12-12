import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { habitatFinish } from "@scenurgy/nature-pack/landscape";
import {
  buildSiteGeometry,
  materializeSitePlant,
  sitePartAtFace,
  siteSurfaceBehavior,
  solveSite,
  type SiteGeometry,
  type SitePlant,
  type SiteRequest,
  type Cell,
} from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  installSiteProviders,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  frontierOrigin,
  planSiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { frontierReply, geometryBytes } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";

const stop = new AbortController().signal;
const forms = ["spruce", "fir", "oak", "birch", "shrub", "tuft"] as const;
const seedling = { at: [-33, 12] as const, seed: 50103, radius: 1.18, height: 4.2 };
const plan = { size: 1, cellSize: 2 * seedling.radius, placed: [] };

/** @param g - Indexed material groups. @param p - Metric envelope.
 * @returns Counted triangles; no dependence on any builder estimate. */
function validate(g: SiteGeometry, p: SitePlant): number {
  let faces = 0;
  for (const b of g.batches) {
    expect(b.positions.every(Number.isFinite)).toBe(true);
    expect(b.colors.every((k) => k >= 0 && k <= 1)).toBe(true);
    for (let k = 0; k < b.positions.length; k += 3) {
      const r = Math.hypot(Number(b.positions[k]), Number(b.positions[k + 2]));
      const y = Number(b.positions[k + 1]);
      if (!(r <= p.radius + 1e-5 && y <= p.height + 1e-5)) throw Error("Plant escaped reservation");
      if (Math.abs(Math.hypot(...b.normals.subarray(k, k + 3)) - 1) > 1e-5)
        throw Error("Invalid plant normal");
    }
    for (let i = 0; i < b.indices.length; i += 3) {
      const label = sitePartAtFace(b, i / 3);
      if (!label || label.owner !== null || !label.part.startsWith("plant:-33:12:" + p.form + ":"))
        throw Error("Missing component");
      const offset = (k: number) => 3 * Number(b.indices[i + k]);
      const vec = (a: number, k: number) =>
        Number(b.positions[offset(a) + k]) - Number(b.positions[offset(0) + k]);
      const cross = (a: number, c: number) => vec(1, a) * vec(2, c) - vec(1, c) * vec(2, a);
      if (!(Math.hypot(cross(1, 2), cross(2, 0), cross(0, 1)) > 1e-10)) throw Error("Empty facet");
      faces++;
    }
  }
  return faces;
}

it.each(forms)(
  "retains attributed %s silhouettes inside their signed reservation at all three tiers",
  async (form) => {
    for (const h of [0.18, 4.2, 21]) {
      const p = { ...seedling, form, height: h, radius: Math.min(6, h * 0.4) };
      let prior = Infinity,
        bytes = Infinity;
      for (const tier of [0, 1, 2] as const) {
        const g = materializeSitePlant(p, tier),
          n = validate(g, p),
          cost = geometryBytes(g.batches);
        expect(n).toBeLessThan(prior);
        expect(cost).toBeLessThan(bytes);
        expect(g.batches.length).toBeLessThanOrEqual(2);
        prior = n;
        bytes = cost;
        if (h === 4.2) expect(materializeSitePlant(p, tier)).toEqual(g);
        for (const b of g.batches)
          for (const part of b.parts) {
            const opt = siteSurfaceBehavior(b.material, part.part);
            expect(opt).toEqual({ opaque: form !== "tuft", solid: b.material === "wood" });
          }
      }
    }
    if (form === "tuft") return;
    const g = materializeSitePlant({ ...seedling, form }, 1);
    const surface = await readSiteSurfaces(g, plan, stop);
    if (!surface) throw Error("Missing exact trunk contact");
    const crown = surface.inspect([0.01, 6, 0], [0, -1, 0], 8);
    expect(crown?.part).toBe("plant:-33:12:" + form + ":leader");
    if (form !== "shrub")
      expect(surface.inspect([0, 0.35, 2], [0, 0, -1], 5)?.part).toBe(
        "plant:-33:12:" + form + ":bole",
      );
    expect(surface.inspect([0, 0.35, 2], [0, 0, 1], 5)).toBeNull();
  },
);

it("keeps visible foliage out of native contact while retaining the tapered trunk", async () => {
  const local = materializeSitePlant({ ...seedling, form: "spruce" }, 1);
  const read = await readSiteSurfaces(local, plan, stop);
  if (!read) throw Error("Missing tree readback");
  const owner = parseDurableId("probe:tree", "");
  await withNativeContacts(
    {
      frame: siteFrame,
      covered: { min: [-10, -10, -10], max: [10, 10, 10] },
      bodies: read.contacts.map((contact) => ({ owner, contact })),
      profile: { radius: 0.28, height: 1.72, maxDistance: 12, endpointError: 0.00001 },
    },
    (q) => {
      expect(q.ray([0.01, 0.4, 2], [0.01, 0.4, -2]).kind).toBe("Hit");
      expect(read.inspect([0.28, 6, 0], [0, -1, 0], 8)?.part).toContain("spruce");
      expect(q.ray([0.28, 6, 0], [0.28, -2, 0]).kind).toBe("Miss");
    },
  );
});

/** @param mesh - Measured survey or its neighbour. @param origin - Local to world
 * shift. @param x - World cut. @param low - Minimum row in metres.
 * @returns Quantised skin witness along the shared rim; indexed vertices on
 * both the wet and dry side, including colour data and shading normals. */
function seam(mesh: SiteGeometry, origin: Cell, x: number, low: number) {
  const found = new Set<string>();
  for (const b of mesh.batches) {
    if (b.material !== "water" && b.material !== "earth") continue;
    for (const r of b.parts) {
      if (r.part === "geologic-section") continue;
      for (let k = r.firstFace * 3; k < (r.firstFace + r.faceCount) * 3; k++) {
        const i = Number(b.indices[k]);
        if (Math.abs(Number(b.positions[3 * i]) + origin[0] - x) > 1e-5) continue;
        const v = Number(b.positions[3 * i + 2]) + origin[1] - low;
        if (v < 0.01 || v > 7.99 * mesh.coverage.cellSize) continue;
        const witness = [
          v,
          Number(b.positions[3 * i + 1]),
          ...b.colors.subarray(i * 4, i * 4 + 3),
          ...b.normals.subarray(i * 3, i * 3 + 3),
        ];
        found.add(b.material + ":" + witness.map((q) => Math.round(q * 10000)).join(","));
      }
    }
  }
  return [...found].sort();
}
it("matches the signed shoreline outside a planted survey and leaves over half a full block for other suppliers", async () => {
  const kit = await installSiteProviders([habitatSitePack]);
  const q: SiteRequest = {
    seed: 717629,
    size: 14,
    cellSize: 2.75,
    relief: 18,
    vegetation: 0.84,
    style: { period: 0.6, hue: 26, richness: 0.4 },
    rivers: 0,
    lakes: 0,
    links: [],
    items: [],
    samples: Array.from({ length: 14 }, (_, x) => ({ layer: "water", value: 1, at: [x, 4] })),
  };
  const solved = solveSite(q, { stock: kit.stock });
  if (solved.kind !== "Witness") throw Error(JSON.stringify(solved));
  const { plan } = solved;
  const active = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const field = planSiteFrontier(q, plan, kit.stock);
  if (field.kind !== "Planned") throw Error(field.detail);
  const left: Cell = [-1, 0];
  const block = frontierReply(buildFrontierBlock(field, left), field, left);
  if (!block.geometry) throw Error("Missing neighbour");
  const x = (-plan.size * plan.cellSize) / 2;
  const before = seam(active, [0, 0], x, x);
  expect(before.some((p) => p.startsWith("water:"))).toBe(true);
  expect(seam(block.geometry, frontierOrigin(plan, left), x, x)).toEqual(before);
  // Stress the cover budget independently of whether a particular field
  // happens to have a sparse crop. No urban reservation can be assumed here.
  const dense = {
    ...field,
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
  for (const cell of [
    [-349891, 9312],
    [15003, -812341],
    [33558982, 93321],
    [8000023, 11345067],
  ] as const) {
    const g = frontierReply(buildFrontierBlock(dense, cell), dense, cell).geometry;
    if (!g) throw Error("Missing signed cover");
    const m = await readSiteSurfaces(g, { size: 8, cellSize: q.cellSize, placed: [] }, stop);
    if (!m) throw Error("Missing physical attribution");
    const contact = m.contacts.reduce(
      (n, s) => n + s.positions.byteLength + s.indices.byteLength,
      0,
    );
    expect(geometryBytes(g.batches) + contact).toBeLessThan(1536 * 1024 - 4096);
    const names = g.batches.flatMap((b) => b.parts.map((r) => r.part));
    expect(names.filter((t) => t.endsWith(":bole")).length).toBeGreaterThan(36);
    const cleared = { ...dense, sample: () => ({ ...dense.sample(), excluded: true }) };
    const stripped = buildFrontierBlock(cleared, cell).geometry;
    expect(stripped?.batches.map((b) => b.material)).toEqual(["earth"]);
  }
});

it("does not alias high address words, accept invalid growth or silently change the dressing pin", async () => {
  const f = (x: number) => habitatFinish(731, x, -1187, 3, 0);
  expect(f(-17).key).not.toBe(f(2 ** 32 - 17).key);
  expect(f(-17)).toEqual(f(-17));
  for (const radius of [NaN, -1, 0, 10])
    expect(() => materializeSitePlant({ ...seedling, form: "fir", radius }, 1)).toThrow();
  const old = habitatSitePack.landscape;
  if (!old) throw Error("Missing source");
  const { version, provider, sample } = old;
  const plain = await installSiteProviders([
    { ...habitatSitePack, landscape: { version, provider, sample } },
  ]);
  const dressed = await installSiteProviders([habitatSitePack]);
  expect(plain.metadata.lock).not.toBe(dressed.metadata.lock);
});
