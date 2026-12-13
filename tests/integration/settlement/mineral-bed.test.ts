import { surveyPigment } from "./survey-pigment";
import { expect, it } from "vitest";
import {
  beddedSitePack,
  runnelSitePack,
  installSiteProviders,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { buildSiteGeometry, type SitePlan } from "@scenurgy/settlement-pack";
import { survey } from "./forest-work";
import { basinBrief } from "../player/p20-basin-input";
import { natureBrief } from "../player/p20-nature-input";
import { bearing, chord, compare, minerals } from "./mineral-read";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";
import { signedWindow } from "./runnel-window";

type Trial = Awaited<ReturnType<typeof survey>>;
type Probe = {
  id: string;
  x: number;
  z: number;
  ground: number;
  oldLow: number;
  oldTop: number;
  top: number;
};
const down = [0, -1, 0] as const;

/** @param old - 1.12 deployment. @param next - Same survey, fitted minerals.
 * @param rows - Old positive air gaps. Read both native frames. The
 * terrain body is shared; only the optical query can identify a chip.
 * Do not call a buried or occluded surface an independently visible stone. */
async function native(old: Trial, next: Trial, rows: Probe[]) {
  const visible = rows
    .filter(
      ({ id, x, z, oldLow, oldTop }) =>
        old.surfaces.inspect([x, 64, z], down, 72)?.part === id &&
        old.surfaces.inspect([x, oldLow - 0.04, z], down, 8)?.part === "ground" &&
        next.surfaces.inspect([x, 64, z], down, 72)?.part === id &&
        !next.surfaces.inspect([x, oldTop + 0.04, z], down, 0.08),
    )
    .sort((a, b) => b.oldLow - b.ground - (a.oldLow - a.ground))
    .slice(0, 8);
  expect(visible.length).toBeGreaterThan(1);
  let peak = 0,
    priorGround = 0;
  for (const item of [old, next])
    await withGalleryGround(item.plan, item.near.mesh, (land, _s, scene) => {
      const query = createSolidRayQuery(scene, () => land.current(), 10, siteWalker.endpointError);
      for (const p of visible) {
        const cast = (y: number, target: number) =>
          query({ ...land.current(), from: [p.x, y, p.z], to: [p.x, target, p.z] });
        const check = (from: number, y: number) => {
          const hit = cast(from, y - 0.04);
          if (hit.kind !== "Hit" || hit.owner !== "survey:land")
            throw Error("Missing mineral contact");
          const delta = Math.abs(hit.position[1] - y);
          // Report the old steep substrate separately. A horizontal
          // cooking error displaces a vertical ray much farther in Y on
          // a cliff. Still require a <4 mm perpendicular plane residual.
          if (y === p.ground) {
            priorGround = Math.max(priorGround, delta);
            expect(Math.abs(delta * hit.normal[1])).toBeLessThan(0.004);
          } else peak = Math.max(peak, delta);
        };
        if (item === old) {
          check(p.oldTop + 0.04, p.oldTop);
          check(p.oldLow - 0.04, p.ground);
          expect(cast(p.oldLow - 0.04, p.ground + 0.04).kind).toBe("Miss");
        } else {
          // No lingering proxy in the air. A short segment that stops
          // ABOVE the old ground must now meet the re-seated chip.
          expect(cast(p.oldTop + 0.04, p.oldTop - 0.04).kind).toBe("Miss");
          const hit = cast(p.top + 0.04, p.ground + 0.005);
          if (hit.kind !== "Hit" || hit.owner !== "survey:land") throw Error("Unbacked chip");
          peak = Math.max(peak, Math.abs(hit.position[1] - p.top));
        }
      }
      return visible.length;
    });
  expect(peak).toBeLessThan(0.004);
  expect(priorGround).toBeLessThan(0.006);
  return { peak, priorGround, probes: visible.length, first: visible[0] };
}

/** @param p - Ordered retained survey. @param id - Actual stable part.
 * @returns Whether the station and immediate neighbours have no evidence
 * of removal, sealed ground, roads, bridge seats or a water cut. */
function dry(p: SitePlan, id: string) {
  const [, i, j] = id.split(":").map(Number);
  if (i === undefined || j === undefined) throw Error("Missing mineral address");
  if (Math.min(i, j) < 1 || Math.max(i, j) >= p.size - 1) return false;
  for (let row = j - 1; row <= j + 1; row++)
    for (let x = i - 1; x <= i + 1; x++) {
      const t = p.tiles[row * p.size + x];
      if (!t || t.water || t.road || t.bridge || t.excluded || (!t.vegetation && !t.rock))
        return false;
    }
  return true;
}

/** @param next - New signed terrain. @param old - Source of the same
 * geometric cut without mineral seats. The outer ring supplies support
 * even for fragments whose terrain is owned by a different signed page. */
async function windowTrial(next: Trial, old: Trial) {
  const pitch = next.plan.cellSize;
  let count = 0,
    xEdge = 0,
    zEdge = 0;
  const stats = await signedWindow(next, old, (near, far, original, contacts, collar) => {
    const check = bearing([...near, ...collar], pitch, 0.28);
    for (const [k, page] of near.entries()) {
      const previous = original[k],
        coarse = far[k],
        contact = contacts[k];
      if (!previous || !coarse || !contact) throw Error("Missing paired page");
      const changed = compare(previous, page.mesh);
      const shapes = minerals(page.mesh, contact),
        distant = minerals(coarse.mesh);
      // Inspect all independent chords and tangent footprints.
      const before = minerals(previous);
      for (const id of changed) {
        const piece = shapes.get(id);
        if (!piece) throw Error("Removed mineral");
        const prior = before.get(id);
        if (!prior) throw Error("No prior shell");
        const { x, z, u, w } = check(piece, page.offset, chord(prior));
        if (id.endsWith(":boulder")) expect(distant.get(id)).toEqual(piece);
        if (x - u < -3.5 * pitch) xEdge++;
        if (z - w < -3.5 * pitch) zEdge++;
        count++;
      }
    }
  });
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info("Bed seam", { count, xEdge, zEdge, ...stats });
  expect(count).toBeGreaterThan(20);
  expect(Math.min(xEdge, zEdge)).toBeGreaterThan(0);
  expect(stats.added).toBe(0);
  return { count, xEdge, zEdge, ...stats };
}

it.each([
  {
    seed: 356093,
    input: basinBrief(0.8, 4.25, 36.8),
    archive: {
      near: "3c4a2dad7628a14cfde610a9bff25f1b0030550daa2e9c1a3c6952e02f27ba20:8da6ea7a78cbe983c5debf09724ea2a3ba5507ea5ef849f391bab0db18fe1857",
      far: "0cdcf9361774a4f163e604a2df127e493ef95f39a9c173ede221e6ac9c265ada:812e8aa37bbab6eb3219bc9f768079bc2489a1c08fed6fac5e0662b73d8c8c05",
      native: "7fd9a1a07db00a86e4c6684e21e77aaacb253d6434356b78304f00bd3f62b4c2",
    },
  },
  {
    seed: 812439,
    input: natureBrief(0.52, 3.83, 28.4),
    archive: {
      near: "1c3095b2ab6049a2dd710b9fba60cc1eb18d27ae7ce3235a7ebe72afdb3a702d:cb5a3ecc8fec3bd3383025aa56d338e288dc365f459165dd71827756dcc330b1",
      far: "841522a0d6e4f47c744ad89b61bd7561db9fb4a96b3712bd83c63252a54a00d4:65fc005b3f7b2e22161199b4a47a7fc192bdb25786461a3e27f82eb78caf8a2a",
      native: "bd8363728b72d3e0ff239c006941e479a8a7f7e1f9a381540f85c234577cf093",
    },
  },
])(
  "seats actual detached mineral shells without moving signed roots, $seed",
  async ({ seed, input, archive }) => {
    const old = await survey(seed, input, runnelSitePack),
      next = await survey(seed, input, beddedSitePack);
    expect(old.plan).toEqual(next.plan);
    await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(next.cold, undefined, old.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    for (const tier of ["near", "far"] as const) {
      expect(surveyPigment(old[tier].mesh)).toBe(archive[tier]);
      for (const key of ["triangles", "bytes", "wire", "draws", "packets"] as const)
        expect(next[tier][key]).toEqual(old[tier][key]);
    }
    expect(old.contact).toBe(archive.native);
    expect(next.contact).not.toBe(old.contact);
    expect(next.charge).toBe(old.charge);
    const mesh = next.near.mesh,
      contact = next.surfaces.contacts.find((c) => c.owner === null);
    if (!contact) throw Error("Missing physical owner");
    const oldMap = minerals(old.near.mesh),
      map = minerals(mesh, contact),
      low = minerals(next.far.mesh);
    const fit = compare(old.near.mesh, mesh),
      coarse = compare(old.far.mesh, next.far.mesh);
    const check = bearing([{ mesh, offset: [0, 0] }], next.plan.cellSize, 0.28);
    const rows: Probe[] = [];
    let above = 0,
      below = 0,
      worst = 0,
      volume = 0;
    for (const [id, body] of map) {
      const main = id.endsWith(":boulder");
      if (fit.has(id) !== dry(next.plan, id) || coarse.has(id) !== (main && fit.has(id)))
        throw Error("Changed protected or omitted dry shell " + id);
      if (!fit.has(id)) continue;
      if (main) expect(low.get(id)).toEqual(body);
      else expect(low.has(id)).toBe(false);
      const prior = oldMap.get(id);
      if (!prior) throw Error("Unknown outcrop");
      const a = chord(prior),
        v = check(body, [0, 0], a);
      volume = Math.max(volume, Math.abs(v.volume / a.volume - 1));
      worst = Math.max(worst, v.error);
      if (main) continue;
      if (a.low > v.y + 0.005) above++;
      if (a.high < v.y) below++;
      if (a.low > v.high + 0.1)
        rows.push({ id, x: v.x, z: v.z, oldLow: a.low, oldTop: a.high, ground: v.y, top: v.high });
    }
    expect(above).toBeGreaterThan(10);
    expect(below).toBeGreaterThan(3);
    expect(volume).toBeLessThan(0.0002);
    expect(fit.size).toBeGreaterThan(50);
    expect(map.size - fit.size).toBeGreaterThan(5);
    const hits = await native(old, next, rows);
    const distant = seed === 812439 ? await windowTrial(next, old) : undefined;
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.info("Bed trial", {
        seed,
        count: map.size,
        fit: fit.size,
        above,
        below,
        worst,
        volume,
        hits,
        distant,
      });
  },
  45000,
);

it("seals continuous burial bounds and proves intermediate values on measured geometry", async () => {
  const landscape = beddedSitePack.landscape;
  if (!landscape) throw Error("Missing measured bed");
  const kit = (rockBurial: number) =>
    installSiteProviders([{ ...beddedSitePack, landscape: { ...landscape, rockBurial } }]);
  for (const v of [NaN, Infinity, 0, 0.099, 0.451])
    await expect(kit(v)).rejects.toThrow("Invalid site terrain contract");
  await expect(installSiteProviders([{ ...beddedSitePack, assessments: [] }])).rejects.toThrow();
  const { plan } = await survey(812439, natureBrief(0.52, 3.83, 28.4), runnelSitePack);
  const locks = new Set<string>();
  for (const fraction of [0.1, 0.236, 0.45]) {
    const stock = await kit(fraction);
    locks.add(stock.metadata.lock);
    const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, stock.stock);
    const check = bearing([{ mesh, offset: [0, 0] }], plan.cellSize, fraction);
    let n = 0;
    for (const [id, body] of minerals(mesh))
      if (dry(plan, id)) {
        check(body);
        n++;
      }
    expect(n).toBeGreaterThan(50);
  }
  expect(locks.size).toBe(3);
}, 30000);
