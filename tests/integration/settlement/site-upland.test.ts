import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  solveSite,
  verifySite,
  observeRiverSpans,
  type Cell,
  type SiteRequest,
  type SiteGeometry,
  type SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  foothillSitePack,
  riparianSitePack,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  frontierLane,
  frontierSide,
  planSiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { frontierReply } from "../../../apps/client/compute/site/packet";

const style = { period: 0.3, richness: 0.45, hue: 75 };
const prior = () => installSiteProviders([riparianSitePack]);
const terrain = () => installSiteProviders([foothillSitePack]);
/** @param request - Independent control case. @param stock - Exact single edition.
 * @returns A real solved and independently admitted survey. */
function solve(request: SiteRequest, stock: SiteStockRegistry) {
  const w = solveSite(request, { stock });
  if (w.kind !== "Witness") throw Error(JSON.stringify({ request, w }));
  expect(verifySite(request, w.plan, stock)).toBe(true);
  return w.plan;
}

it("matches an independent all-pairs bank envelope without changing a wet station, tree density or rock field", async () => {
  const old = await prior(),
    fresh = await terrain();
  expect(fresh.metadata.lock).not.toBe(old.metadata.lock);
  let compared = 0,
    affected = 0,
    rejected = 0;
  for (let k = 0; k < 45; k++) {
    const n = 17 + ((k * 17) % 29),
      pitch = [1, 1.341, 2.7, 5.34, 9.17][k % 5] ?? 1,
      relief = k % 11 ? 6 + ((13 * k) % 35) : 0;
    const r: SiteRequest = {
      size: n,
      seed: 1846377 + k * 241,
      cellSize: pitch,
      relief,
      vegetation: 0.38,
      style,
      rivers: 1 + (k % 3),
      lakes: k % 2,
      samples: [],
      items: [],
      links: [],
    };
    const a = solve(r, old.stock),
      b = solve(r, fresh.stock);
    expect(b.rivers).toEqual(a.rivers);
    expect(b.lakes).toEqual(a.lakes);
    const free = Math.min(0.07, pitch * 0.032),
      reach = Math.max(3.4, (0.56 * relief) / pitch);
    const heads = a.tiles.flatMap((t, i) =>
      t.water && t.y > 0
        ? [{ x: i % n, z: Math.floor(i / n), v: Math.sqrt(Math.min(relief, t.y + free)) }]
        : [],
    );
    let bad = -1;
    for (const [i, t] of a.tiles.entries()) {
      const other = b.tiles[i];
      if (
        !other ||
        t.water !== other.water ||
        t.vegetation !== other.vegetation ||
        t.rock !== other.rock
      )
        throw Error("Authority drift");
      if (t.water || !heads.length) {
        if (t.y !== other.y) throw Error("Spurious regrade");
        continue;
      }
      // All-pairs reference, no shared transform. 1.2.1 has already clamped
      // the first ring, so its unmodified dry base is only known farther away.
      let amplitude = 0,
        firstRing = false;
      for (const h of heads) {
        const dx = Math.max(0, Math.abs(h.x - (i % n)) - 1),
          dz = Math.max(0, Math.abs(h.z - Math.floor(i / n)) - 1);
        if (!dx && !dz) firstRing = true;
        const cost = (Math.sqrt(0.38 * relief + free) * (dx * dx + dz * dz)) / (reach * reach);
        amplitude = Math.max(amplitude, h.v - cost);
      }
      if (firstRing) {
        if (other.y + 1e-8 < amplitude * amplitude) throw Error("Sunken bank");
        continue;
      }
      const expected = t.y + amplitude * amplitude * (1 - t.y / relief);
      if (Math.abs(other.y - expected) > 1e-8)
        throw Error(JSON.stringify({ k, i, expected, other }));
      compared++;
      if (other.y > t.y + 0.3) {
        affected++;
        bad = i;
      }
    }
    if (bad >= 0) {
      const forged = { ...b, tiles: b.tiles.map((t, i) => (i === bad ? { ...t, y: 0 } : t)) };
      expect(verifySite(r, forged, fresh.stock)).toBe(false);
      rejected++;
    }
  }
  expect(compared).toBeGreaterThan(19000);
  expect(affected).toBeGreaterThan(1800);
  expect(rejected).toBeGreaterThan(25);
}, 30000);

/** @param g - Real indexed retained or rebased frame. @param at - Station
 * relative to the first column and row in this geometry. @param n - Frame side.
 * @param pitch - Physical spacing. @param wet - Exact required classification.
 * @returns Elevation of the emitted, attributed station or an explicit refusal. */
function indexed(g: SiteGeometry, at: Cell, n: number, pitch: number, wet: boolean) {
  const [x, z] = at.map((i) => Math.fround((i + 0.5 - n / 2) * pitch));
  let h: number | undefined;
  for (const batch of g.batches)
    for (const p of batch.parts) {
      if (
        p.owner !== null ||
        !(wet ? ["water", "shallows", "cascade"] : ["bank", "ground"]).includes(p.part)
      )
        continue;
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const j = 3 * Number(batch.indices[i]),
          v = batch.positions;
        if (v[j] !== x || v[j + 2] !== z) continue;
        const y = Number(v[j + 1]);
        if (h !== undefined && h !== y) throw Error("Two surfaces on one bearing");
        h = y;
      }
    }
  if (h === undefined) throw Error("Missing indexed bearing");
  return h;
}

/** @param g - Signed block. @param at - Free dry witness. @param pitch - Station metres.
 * @param y - Independently measured CPU plan elevation. Confirm the real bank
 * is a native support, not just a high coloured vertex. */
async function nativeBank(g: SiteGeometry, at: Cell, pitch: number, y: number) {
  const bodies = g.batches
    .filter((b) => b.material === "earth")
    .map((b) => ({
      owner: parseDurableId("probe:bank", ""),
      contact: { positions: b.positions, indices: b.indices },
    }));
  const x = (at[0] + 0.5 - frontierSide / 2) * pitch,
    z = (at[1] + 0.5 - frontierSide / 2) * pitch;
  await withNativeContacts(
    {
      frame: siteFrame,
      covered: { min: [-80, -1, -80], max: [80, 60, 80] },
      bodies,
      profile: { radius: 0.28, height: 1.72, maxDistance: 64, endpointError: 0.00001 },
    },
    (q) => {
      const hit = q.ray([x, y + 4, z], [x, Math.max(-0.5, y - 4), z]);
      expect(hit.kind).toBe("Hit");
      if (hit.kind === "Hit") expect(hit.position[1]).toBeCloseTo(y, 2);
    },
  );
}

it.each([1.131, 4.713])(
  "avoids an artificial aqueduct on a retained and cold signed reach at pitch %s",
  async (pitch) => {
    const old = await prior(),
      fresh = await terrain();
    const r: SiteRequest = {
      size: 38,
      seed: 3741354,
      relief: 20.7,
      cellSize: pitch,
      vegetation: 0,
      style,
      rivers: 2,
      lakes: 3,
      samples: [],
      links: [],
      items: [],
    };
    const a = solve(r, old.stock),
      b = solve(r, fresh.stock);
    const past = planSiteFrontier(r, a, old.stock),
      next = planSiteFrontier(r, b, fresh.stock);
    if (past.kind !== "Planned" || next.kind !== "Planned") throw Error("No admitted continuation");
    expect(next.ports).toEqual(past.ports);
    const port = next.ports.slice().sort((a, b) => b.y - a.y)[0];
    if (!port || port.y < 6) throw Error("Lost upstream grade");
    const depth = 26;
    const [lo, hi] = frontierLane(port, depth, r.seed);
    const coord = (i: 0 | 1, c: number) =>
      port.out[i] === 0 ? c : port.at[i] + depth * port.out[i];
    const along = (c: number): Cell => [coord(0, c), coord(1, c)];
    for (let c = lo - 5; c <= hi + 5; c++) {
      const p = along(c),
        u = past.sample(...p),
        v = next.sample(...p);
      expect(v.water).toBe(u.water);
      if (v.water) expect(v.y).toBe(u.y);
    }
    const p = along(hi + 2);
    const low = past.sample(...p),
      raised = next.sample(...p);
    expect(raised.water).toBe(false);
    expect(low.y).toBeLessThan(port.y - 4);
    expect(raised.y).toBeGreaterThan(port.y - 0.23);
    const cell: Cell = [Math.floor(p[0] / frontierSide), Math.floor(p[1] / frontierSide)];
    const local: Cell = [p[0] - cell[0] * frontierSide, p[1] - cell[1] * frontierSide];
    const inland = b.tiles.findIndex((t, i) => !t.water && t.y > Number(a.tiles[i]?.y) + 1);
    if (inland < 0) throw Error("No inland uplift");
    const sample: Cell = [inland % r.size, Math.floor(inland / r.size)];
    for (const detail of ["near", "far"] as const) {
      for (const [field, measured] of [
        [past, low],
        [next, raised],
      ] as const) {
        const g = buildFrontierBlock(field, cell, detail);
        if (!g.geometry) throw Error("Missing grade");
        expect(indexed(g.geometry, local, frontierSide, pitch, false)).toBe(
          Math.fround(measured.y),
        );
        if (detail === "near") {
          expect(frontierReply(g, field, cell).cell).toEqual(cell);
          if (field === next) await nativeBank(g.geometry, local, pitch, measured.y);
        }
      }
      for (const [survey, stock] of [
        [a, old.stock],
        [b, fresh.stock],
      ] as const) {
        const g = buildSiteGeometry(survey, detail, 0, r.size, undefined, stock);
        expect(indexed(g, sample, r.size, pitch, false)).toBe(
          Math.fround(Number(survey.tiles[inland]?.y)),
        );
        expect(indexed(g, port.at, r.size, pitch, true)).toBe(Math.fround(port.y));
      }
    }
  },
  30000,
);

it("protects explicit heights, exclusions, frontage and registered bridge seats from dry uplift", async () => {
  const old = await prior(),
    fresh = await terrain();
  const size = 29;
  const scope = Array.from({ length: size * size }, (_, i) => i).filter(
    (i) => Math.abs((i % size) - 14) < 7 && Math.abs(Math.floor(i / size) - 14) < 7,
  );
  let elevated = 0;
  for (let k = 0; k < 12; k++) {
    const pin: Cell = [4, 5];
    const r: SiteRequest = {
      seed: 32719 + k * 43,
      style,
      size,
      cellSize: 1.5 + (k % 4),
      vegetation: 0.52,
      relief: 18 + k,
      rivers: 1,
      lakes: 0,
      samples: [
        { layer: "height", at: [4, 3], value: 0.14 },
        { layer: "exclude", at: [3, 4], value: 1 },
      ],
      items: [
        {
          id: "post",
          form: "lamp",
          style,
          pin,
          width: 1,
          depth: 1,
          entrance: false,
          floors: 1,
          support: "land",
        },
      ],
      links: [],
      features: [{ id: "brook", kind: "river", crossing: true, allowedCells: scope }],
    };
    const a = solve(r, old.stock),
      b = solve(r, fresh.stock);
    expect(b.placed).toEqual(a.placed);
    expect(observeRiverSpans(r, b)).toEqual(observeRiverSpans(r, a));
    const bridge = observeRiverSpans(r, b)?.get("brook");
    expect(bridge).toBeDefined();
    if (b.tiles.some((t, i) => t.y > Number(a.tiles[i]?.y) + 0.2)) elevated++;
    for (const [i, t] of a.tiles.entries()) {
      const x = i % size,
        z = Math.floor(i / size);
      if (
        t.road ||
        t.water ||
        t.excluded ||
        (Math.abs(x - pin[0]) <= 1 && Math.abs(z - pin[1]) <= 1) ||
        (x === 4 && z === 3)
      )
        expect(b.tiles[i]).toEqual(t);
    }
  }
  expect(elevated).toBeGreaterThan(5);
}, 30000);
