import { expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  solveSite,
  verifySite,
  observeRiverSpans,
  buildSiteGeometry,
  sitePartAtFace,
  type SiteGeometry,
  type SitePlan,
  type Cell,
  type SiteSample,
  type SiteRequest,
} from "@scenurgy/settlement-pack";
import {
  riparianSitePack,
  foothillSitePack,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier, buildFrontierBlock } from "@scenurgy/settlement-pack/frontier";
import { frontierReply } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";

const style = { period: 0.24, hue: 85, richness: 0.48 };
const kit = () => installSiteProviders([riparianSitePack]);
const stop = new AbortController().signal;

it("keeps every named deck on its declared channel, inside its mask and on two dry bearings", async () => {
  const { stock } = await kit();
  const size = 31;
  const allowedCells = Array.from({ length: size * size }, (_, i) => i).filter(
    (i) => Math.abs((i % size) - 15) < 9 && Math.abs(Math.floor(i / size) - 15) < 9,
  );
  let high = 0;
  for (let k = 0; k < 24; k++) {
    const r: SiteRequest = {
      seed: 823361 + 103 * k,
      size,
      cellSize: 1.3 + (k % 6) * 0.8,
      relief: 16 + k,
      vegetation: 0.28,
      rivers: 1,
      lakes: 0,
      style,
      samples: [{ layer: "water", at: [27, 4], value: 1 }],
      links: [],
      items: [],
      features: [{ id: "rapids", kind: "river", allowedCells, crossing: true }],
    };
    const result = solveSite(r, { stock });
    if (result.kind !== "Witness") throw Error(JSON.stringify({ k, result }));
    const p = result.plan;
    const span = observeRiverSpans(r, p)?.get("rapids");
    if (!span) throw Error("No measured transverse bearing");
    expect(p.rivers[0]).toContainEqual(span.channel);
    expect(level(p, [27, 4])).toBe(0);
    const seats = span.stations.map(([x, z]) => x + size * z);
    for (const [k, i] of seats.entries()) {
      const t = p.tiles[i],
        wet = k > 0 && k < seats.length - 1;
      expect(allowedCells).toContain(i);
      expect(t).toMatchObject({ road: true, water: wet, bridge: wet, ...(wet && { y: 0 }) });
    }
    if (p.tiles.some((t) => t.water && t.y > 0)) high++;
    expect(
      verifySite(
        r,
        { ...p, tiles: p.tiles.map((t, i) => (i === seats[0] ? { ...t, road: false } : t)) },
        stock,
      ),
    ).toBe(false);
  }
  expect(high).toBeGreaterThan(8);
}, 30000);
const level = (p: SitePlan, [x, z]: Cell) => Number(p.tiles[z * p.size + x]?.y);

it("measures free wet head, bends and control stops over disjoint pitches, scales and orientations", async () => {
  const { stock } = await kit();
  let graded = 0,
    bends = 0,
    falls = 0,
    alongX = 0,
    total = 0;
  for (let k = 0; k < 96; k++) {
    const r: SiteRequest = {
      seed: 712403 + 97 * k,
      size: 16 + (k % 24),
      cellSize: [1, 1.7, 3.1, 6.5, 9][k % 5] ?? 1,
      relief: k % 13 === 0 ? 0 : 2 + ((k * 7) % 39),
      vegetation: 0.32,
      rivers: 1 + (k % 2),
      lakes: k % 3 === 0 ? 1 : 0,
      style,
      samples: [],
      links: [],
      items: [],
    };
    const result = solveSite(r, { stock });
    if (result.kind !== "Witness") throw Error(JSON.stringify({ k, result }));
    const p = result.plan;
    expect(verifySite(r, p, stock)).toBe(true);
    for (const path of p.rivers) {
      const h = path.map((c) => level(p, c));
      expect(h.every((v, i) => v >= 0 && v <= (h[i - 1] ?? r.relief))).toBe(true);
      expect(h.at(-1)).toBe(0);
      if (!r.relief) expect(h.every((v) => v === 0)).toBe(true);
      if (Number(h[0]) > 0) graded++;
      if (path.length > r.size + 2) bends++;
      if (path[0]?.[0] === 0) alongX++;
      if (h.some((v, i) => Number(h[i - 1]) - v > r.cellSize * 0.3)) falls++;
      total++;
    }
    for (const lake of p.lakes) expect(lake.every((c) => level(p, c) === 0)).toBe(true);
  }
  expect(total).toBe(144);
  expect(graded).toBeGreaterThan(88);
  expect(falls).toBeGreaterThan(42);
  expect(bends).toBeGreaterThan(68);
  expect(alongX).toBeGreaterThan(35);
  expect(total - alongX).toBeGreaterThan(35);
}, 30000);

/** @param geometry - Actually indexed opaque water. @param x - World abscissa.
 * @param z - World ordinate. @returns The nearest drawn water height and label,
 * measured with a fresh triangle query rather than a proposal interpolation. */
function waterAt(geometry: SiteGeometry, x: number, z: number) {
  const ray = new Ray(new Vector3(x, 64, z), new Vector3(0, -1, 0));
  let y = -Infinity,
    part = "";
  for (const batch of geometry.batches) {
    if (batch.material !== "water") continue;
    const at = (j: number) => Vector3.FromArray(batch.positions, 3 * Number(batch.indices[j]));
    for (let i = 0; i < batch.indices.length; i += 3) {
      const hit = ray.intersectsTriangle(at(i), at(i + 1), at(i + 2));
      if (!hit || 64 - hit.distance <= y) continue;
      const slot = sitePartAtFace(batch, i / 3);
      if (!slot || slot.owner !== null) throw Error("Foreign river");
      y = 64 - hit.distance;
      part = slot.part;
    }
  }
  return { y, part };
}

it.each(
  [riparianSitePack, foothillSitePack].flatMap((pack) =>
    [false, true].map((transposed) => ({ pack, transposed })),
  ),
)(
  "cold-builds a named mountain stream: indexed lip, optical ray, native bank and signed source ($pack.version, transpose $transposed)",
  async ({ pack, transposed }) => {
    const size = 29,
      cellSize = transposed ? 3.125 : 1.75;
    const at = (u: number, v: number): Cell => (transposed ? [v, u] : [u, v]);
    const samples: SiteSample[] = [];
    // Only two boundary stations remain open. No reach, grade or drop is authored.
    for (let u = 0; u < size; u++)
      for (let v = 0; v < size; v++)
        if ((u === 0 || v === 0 || u === size - 1 || v === size - 1) && v !== 12)
          samples.push({ layer: "water", at: at(u, v), value: 0 });
    samples.push({ layer: "height", at: at(19, 3), value: 0.77 });
    const install = await installSiteProviders([pack]);
    const root = {
      world: parseDurableId("stream:mountain", ""),
      timeline: parseDurableId("stream:valley", ""),
      catalog: install.metadata.lock,
      seed: parseWorldSeed(transposed ? 646559 : 412113),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const journal = new WorldJournal(root);
    const host = await siteGeneration(journal, undefined, { installation: install });
    const command = canonicalJson(
      siteDraft(root, {
        size,
        cellSize,
        style,
        samples,
        links: [],
        items: [{ id: "camp", form: "lamp", pin: at(23, 25) }],
        vegetation: 0,
        relief: 31,
        rivers: 0,
        lakes: 0,
        features: [{ id: "torrent", kind: "river" }],
      }),
    );
    const outcome = await host.handle(command, stop);
    if (outcome.kind !== "Committed") throw Error(JSON.stringify(outcome));
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const fresh = await installSiteProviders([pack]);
    const { request, plan: p } = await restoreSite(cold, undefined, fresh);
    const line = p.rivers[0];
    if (!line) throw Error("Missing named course");
    expect(line[0]).toEqual(at(0, 12));
    expect(level(p, at(19, 3))).toBeCloseTo(31 * 0.77, 8);
    const h = line.map((c) => level(p, c));
    const lip = h.findIndex((v, i) => v - Number(h[i + 1]) > cellSize * 0.3);
    const a = line[lip],
      b = line[lip + 1];
    if (!a || !b) throw Error("Missing bedrock step " + JSON.stringify(h));
    const high = level(p, a),
      low = level(p, b);
    const index = a[0] + a[1] * size;
    const forged = {
      ...p,
      tiles: p.tiles.map((t, i) => (i === index ? { ...t, y: high - 0.041 } : t)),
    };
    expect(verifySite(request, forged, fresh.stock)).toBe(false);
    expect(planSiteFrontier(request, forged, fresh.stock).kind).toBe("Unresolved");
    const centre = (i: number) => (i + 0.5 - size / 2) * cellSize;
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const reach = (u: number, v: number): Cell => [
      centre(a[0] + u * dx - v * dz),
      centre(a[1] + u * dz + v * dx),
    ];
    const [x, z] = reach(0.47, 0.04);
    const near = buildSiteGeometry(p, "near", 0, size, undefined, fresh.stock);
    for (const geometry of [near, buildSiteGeometry(p, "far", 0, size, undefined, fresh.stock)]) {
      const crest = waterAt(geometry, ...reach(0.35, 0.04));
      const pool = waterAt(geometry, ...reach(0.67, 0.04));
      const spray = waterAt(geometry, x, z);
      expect(crest.y).toBeCloseTo(high, 4);
      expect(pool.y).toBeCloseTo(low, 4);
      expect(spray.part).toBe("cascade");
      expect(spray.y).toBeGreaterThan(low);
      expect(spray.y).toBeLessThan(high);
    }
    const surface = await readSiteSurfaces(near, p, stop);
    if (!surface) throw Error("Missing optical and solid lease");
    expect(surface.inspect([x, high + 2, z], [0, -1, 0], high - low + 4)?.part).toBe("cascade");
    await withNativeContacts(
      {
        frame: siteFrame,
        covered: { min: [-240, -65, -240], max: [240, 256, 240] },
        bodies: surface.contacts.map((contact) => ({
          owner: parseDurableId("probe:surface", ""),
          contact,
        })),
        profile: { radius: 0.28, height: 1.72, maxDistance: 64, endpointError: 0.00001 },
      },
      (q) => {
        expect(q.ray([x, high + 1, z], [x, low - 1, z]).kind).toBe("Miss");
        const [bx, bz] = reach(0, 1);
        const hit = q.ray([bx, 36, bz], [bx, -1, bz]);
        expect(hit.kind).toBe("Hit");
        if (hit.kind === "Hit") expect(hit.position[1]).toBeGreaterThan(high);
      },
    );
    const frontier = planSiteFrontier(request, p, fresh.stock);
    if (frontier.kind !== "Planned") throw Error(frontier.detail);
    const source = frontier.ports.find((port) => port.feature === "torrent" && port.y > 0);
    expect(source?.y).toBe(h[0]);
    expect(frontier.sample(...at(-1, 12)).y).toBe(h[0]);
    const cell = at(-1, 1);
    const block = buildFrontierBlock(frontier, cell);
    expect(frontierReply(block, frontier, cell)).toEqual(block);
    const flattened = structuredClone(block);
    for (const batch of flattened.geometry?.batches ?? [])
      if (batch.material === "water")
        for (let j = 1; j < batch.positions.length; j += 3) batch.positions[j] = 0;
    expect(() => frontierReply(flattened, frontier, cell)).toThrow("Missing channel station");
  },
  30000,
);
