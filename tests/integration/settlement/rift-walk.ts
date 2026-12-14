import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { assert, expect } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import {
  inspectDescent,
  materializeDescent,
  siteRangeBehavior,
  type Cell,
  type SitePlacement,
  type DescentDemand,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  buildFrontierBlock,
  frontierOrigin,
  frontierPacketBytes,
  frontierSide,
  roadSurface,
} from "@scenurgy/settlement-pack/frontier";
import { siteFrame } from "@scenurgy/settlement-pack/specialists";
import { siteWalker, type SiteGround } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  prepareFrontierSolids,
  frontierContacts,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { inFrontierBasis } from "../../../apps/client/rendering/site/frontier-basis";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { native } from "../physics/static-contact-scene";
import { withNativeContacts, type ContactQueries } from "../physics/native-contact-chamber";
import { transport } from "../assets/site-transport";
import { type survey } from "./forest-work";
import { dirs, front } from "./site-footpath";
import { fingerprint } from "./wet-rim";

type Trial = Awaited<ReturnType<typeof survey>>;
type Walker = Pick<SiteGround, "current" | "advance" | "controller">;
const signal = new AbortController().signal;

/** @param item - Ground incision with its single outward approach.
 * @param pitch - Survey spacing. @param size - Retained side length in cells.
 * @returns Outward page and entry frame.
 * Extend the facing axis from the apron across any retained trail to the
 * border. The next quad always belongs to an independently signed page. */
function entrance(item: SitePlacement, pitch: number, size: number) {
  const [dx, dz] = dirs[item.turn],
    [fx, fz] = front(item);
  const end = size - 1;
  const inset = dx ? (dx < 0 ? fx : end - fx) : dz < 0 ? fz : end - fz;
  assert(Number.isInteger(inset) && inset >= 0);
  const x = fx + inset * dx,
    z = fz + inset * dz;
  assert(dx !== 0 ? x === (dx < 0 ? 0 : end) : z === (dz < 0 ? 0 : end));
  // Quad ownership follows its lower station, not the sample to which
  // the walker is heading. Positive faces keep the last survey index.
  const peer: Cell = [
    Math.floor(Math.min(x, x + dx) / frontierSide),
    Math.floor(Math.min(z, z + dz) / frontierSide),
  ];
  return {
    dx,
    dz,
    x,
    z,
    inset,
    peer,
    external: ["frontier", ...peer].join(":"),
    start: ((item.depth + 1) * pitch) / 2 + (inset + 0.91) * pitch,
  };
}

/** @param w - Cold World. @param item - Installed owner.
 * @param q - Exact physical service. @param detail - Sample count on the collar.
 * @param origin - Signed native origin in centred survey metres.
 * @param g - One uninterrupted capsule. @param ray - Live solid query.
 * @returns Number of input ticks including the entire reverse path. */
function roundTrip(
  w: Trial,
  item: SitePlacement,
  q: DescentDemand,
  detail: 8 | 16,
  origin: Cell,
  g: Walker,
  ray: ContactQueries["ray"],
) {
  const pitch = w.plan.cellSize,
    { dx, dz, external, start, inset, x: rimX, z: rimZ } = entrance(item, pitch, w.plan.size);
  const checked = inspectDescent(item, materializeDescent(q, item, pitch, w.plan.seed, detail), q);
  assert(checked.kind === "Measured");
  const ox = (item.at[0] + 0.5 - w.plan.size / 2) * pitch - origin[0],
    oz = (item.at[1] + 0.5 - w.plan.size / 2) * pitch - origin[1];
  // Start from the signed neighbour's height, not the cave sill: the path
  // can climb or drop more than the capsule can settle in a single tick.
  const rim = w.plan.tiles[rimX + rimZ * w.plan.size];
  assert(rim);
  const spawn: Vec3 = [ox + dx * start, (inset ? rim.y : item.y) + 1.15, oz + dz * start];
  if (inset) {
    // Match the real signed-road admission gate: a 30 mm half-ray cannot
    // reach bare soil 45 mm beneath the path; cooked vertices can quantize.
    const hub = (x: number, z: number, ground: number, owner: string) => {
      const y = roadSurface(ground, false);
      const hit = ray([x, y + 0.03, z], [x, y - 0.03, z]);
      assert(hit.kind === "Hit" && hit.owner === owner && hit.normal[1] >= 0.85);
      expect(Math.abs(hit.position[1] - y)).toBeLessThanOrEqual(0.004);
    };
    hub(spawn[0], spawn[2], rim.y, external);
    // Probe 3 cm inside each hub, avoiding a ray on the exact owner seam.
    for (let i = 0; i <= inset; i++) {
      const tile = w.plan.tiles[rimX - i * dx + (rimZ - i * dz) * w.plan.size];
      assert(tile?.road && !tile.water && !tile.bridge);
      const d = start - (i + 0.91) * pitch - 0.03;
      const p: Vec3 = [ox + dx * d, tile.y + 0.8, oz + dz * d];
      hub(p[0], p[2], tile.y, "survey:land");
      expect(
        w.surfaces.inspect([p[0] + origin[0], p[1], p[2] + origin[1]], [0, -1, 0], 2),
      ).toMatchObject({ owner: null, part: "path" });
    }
  }
  assert(
    g.controller.reset(g.current(), spawn).kind === "Placed" &&
      g.controller.snapshot()?.support === external,
  );
  // Integer local ticks avoid accumulated drift after four turns. The
  // complete route comes from geometric inspection, not the producer.
  const owners = [external],
    step = siteWalker.stepMetres;
  let tx = 0,
    tz = 0,
    ticks = 0;
  const to = (x: number, z: number) => {
    const u = Math.round(x / step),
      v = Math.round((z - start) / step);
    assert(tx === u || tz === v);
    while (tx !== u || tz !== v) {
      const a = Math.sign(u - tx),
        b = Math.sign(v - tz);
      g.advance();
      const s = g.controller.step(g.current(), [a * dz + b * dx, b * dz - a * dx]);
      if (s.kind !== "Moved") throw Error(JSON.stringify({ s, ticks, detail, tx, tz }));
      tx += a;
      tz += b;
      ticks++;
      if (s.pose.support !== owners.at(-1)) owners.push(s.pose.support);
    }
  };
  let high: Vec3 | undefined;
  for (const [x, h, z] of checked.route) {
    to(x, z);
    if (x !== 0 || z !== -6) continue;
    const pose = g.controller.snapshot();
    assert(pose);
    const p = pose.centre;
    // Probe the two different shelves at the exact same XZ. A ray hit
    // alone cannot distinguish a rendered ceiling from an occupied slab.
    const hit = (dy: number, part: string) => {
      const r = ray(p, [p[0], p[1] + dy, p[2]]);
      assert(r.kind === "Hit" && r.owner === "site:" + item.id);
      if (detail === 16)
        expect(
          w.surfaces.inspect([p[0] + origin[0], p[1], p[2] + origin[1]], [0, Math.sign(dy), 0], 6),
        ).toMatchObject({ owner: item.id, part: "descent:" + (high ? "3" : "0") + ":" + part });
      return r.position;
    };
    const floor = hit(-2, "floor"),
      roof = hit(4, "vault");
    expect(Math.abs(floor[1] - item.y - h)).toBeLessThan(0.009);
    expect(roof[1] - floor[1]).toBeGreaterThan(siteWalker.height);
    if (!high) high = floor;
    else {
      expect(Math.hypot(high[0] - floor[0], high[2] - floor[2])).toBeLessThan(0.001);
      expect(Math.abs(high[1] - floor[1] - q.fallMm / 1000)).toBeLessThan(0.009);
      expect(high[1] - roof[1]).toBeGreaterThan(0.44);
    }
  }
  assert(high);
  for (const [x, , z] of [...checked.route].reverse()) to(x, z);
  to(0, start);
  const final = g.controller.snapshot();
  assert(final);
  expect(Math.hypot(final.centre[0] - spawn[0], final.centre[2] - spawn[2])).toBeLessThan(0.001);
  expect(owners).toEqual([external, "survey:land", "site:" + item.id, "survey:land", external]);
  return ticks;
}

/** @param mesh - Unmodified far Worker draw.
 * @param item - The one tested owner. @returns Its actual solid triangles.
 * This is a laboratory control, NOT a live lease: no near label is
 * fabricated and a missing face cannot be replaced from the writer. */
function detachedBody(mesh: SiteGeometry, item: SitePlacement) {
  const positions: number[] = [];
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (range.owner !== item.id || !siteRangeBehavior(batch, range).solid) continue;
      for (let j = 3 * range.firstFace; j < 3 * (range.firstFace + range.faceCount); j++) {
        const k = 3 * Number(batch.indices[j]);
        positions.push(
          Number(batch.positions[k]),
          Number(batch.positions[k + 1]),
          Number(batch.positions[k + 2]),
        );
      }
    }
  assert(positions.length && positions.length / 3 < 65536);
  return {
    positions: Float32Array.from(positions),
    indices: Uint16Array.from({ length: positions.length / 3 }, (_, i) => i),
  };
}

/** @param w - Restored World and installed survey.
 * @param item - Measured owner. @param q - Exact physical service.
 * @param comparison - Archived border control or requested independent order.
 * @returns Fresh window fingerprints by address and native round trip. */
export async function walkRiftWindow(
  w: Trial,
  item: SitePlacement,
  q: DescentDemand,
  comparison: { archive: Trial } | { reverse: boolean },
) {
  const { request, plan, kit, cold } = w,
    pitch = plan.cellSize;
  const { peer, dx, dz, x, z, inset } = entrance(item, pitch, w.plan.size);
  const centre: Cell = [Math.max(0, peer[0] - 1), Math.max(0, peer[1] - 1)];
  const fieldOf = (s: Trial) => planSiteFrontier(s.request, s.plan, s.kit.stock, s.kit);
  const field = fieldOf(w),
    previous = "archive" in comparison ? fieldOf(comparison.archive) : undefined;
  assert(field.kind === "Planned");
  if (previous) {
    assert(previous.kind === "Planned" && inset === 0);
    expect(field.ports).toEqual(previous.ports);
  } else {
    assert(inset > 0);
    expect(field.ports).toContainEqual(
      expect.objectContaining({ kind: "road", at: [x, z], out: [dx, dz] }),
    );
  }
  const reverse = "reverse" in comparison ? comparison.reverse : dx === 0;
  const pages: (string | undefined)[] = [];
  assert(field.ports.some((p) => p.kind === "river"));
  const head = cold.head(),
    log = new Telemetry("test.rift", false),
    span = log.start("rift");
  const worker = transport(log, kit);
  let neighbour: SiteGeometry | undefined,
    ticks = 0;
  try {
    const read = await openFrontierReader(
      worker.pool,
      request,
      field,
      log,
      log.inject(span),
      kit.metadata.lock,
    );
    await native(async (scene) => {
      const base = await prepareFrontierSolids(scene, field, w.near.mesh, signal);
      const physical = frontierContacts(scene, field, base, () => cold.head() === head);
      const blocks: FrontierSolids[] = [];
      try {
        for (let i = 0; i < 25; i++) {
          const k = reverse ? 24 - i : i;
          const cell: Cell = [centre[0] + (k % 5) - 2, centre[1] + Math.floor(k / 5) - 2];
          const { geometry } = await read(cell, signal);
          pages[k] = geometry && fingerprint(geometry);
          if (previous) {
            const before = buildFrontierBlock(previous, cell).geometry;
            expect(pages[k]).toBe(before && fingerprint(before));
          }
          if (cell[0] === peer[0] && cell[1] === peer[1]) neighbour = geometry;
          blocks.push(
            await prepareFrontierSolids(
              scene,
              field,
              geometry,
              signal,
              cell,
              undefined,
              1536 * 1024 - (geometry ? frontierPacketBytes(geometry) : 0),
            ),
          );
        }
        expect(worker.detached()).toBe(true);
        const missing = blocks.filter((b) => b.cell?.[0] !== peer[0] || b.cell[1] !== peer[1]);
        expect(missing.length).toBe(24);
        expect(physical.admit(centre, missing)).toBe(false);
        expect(physical.admit(centre, blocks), physical.rejection).toBe(true);
        const live = physical.ready;
        assert(live);
        expect(live.water).toBeGreaterThan(0);
        const g = live.ground;
        const ray = createSolidRayQuery(scene, () => g.current(), 10, siteWalker.endpointError);
        ticks = roundTrip(w, item, q, 16, live.origin, g, (from, to) =>
          ray({ ...g.current(), from, to }),
        );
      } finally {
        physical.dispose();
        for (const b of blocks) b.dispose();
        base.dispose();
      }
    });
  } finally {
    worker.pool.dispose();
    log.finish(span, ticks ? "ok" : "error");
  }
  assert(neighbour);
  expect(cold.head()).toBe(head);
  return { neighbour, ticks, pages };
}

/** @param w - Restored installation after the metric upgrade.
 * @param older - Independently materialized legacy control at the same site.
 * @param item - Exact placement. @param q - Metric grant.
 * @returns Steps over live near and detached coarse test bodies. */
export async function crossRift(w: Trial, older: Trial, item: SitePlacement, q: DescentDemand) {
  const { plan, cold } = w,
    pitch = plan.cellSize,
    head = cold.head();
  const { peer, external, dx, dz } = entrance(item, pitch, plan.size);
  const { neighbour, ticks } = await walkRiftWindow(w, item, q, { archive: older });
  expect(await readSiteSurfaces(w.far.mesh, plan, signal)).toBeUndefined();
  const read = await readSiteSurfaces(
    neighbour,
    { size: frontierSide, cellSize: pitch, placed: [] },
    signal,
  );
  const signed = read?.contacts[0];
  assert(signed && signed.owner === null);
  const bodies = w.surfaces.contacts.map((c) => ({
    owner: parseDurableId(c.owner === null ? "survey:land" : "site:" + c.owner, ""),
    contact: c.owner === item.id ? detachedBody(w.far.mesh, item) : c,
  }));
  bodies.push({
    owner: parseDurableId(external, ""),
    contact: inFrontierBasis(signed, { origin: [0, 0], shift: frontierOrigin(plan, peer) }),
  });
  // The coarse control only has one adjoining signed page. Limit its
  // query strip to the common transverse span of that page and the
  // retained survey, not a fictitious rectangular ring of neighbours.
  const half = (plan.size - 1) / 2;
  const axes = [dx, dz] as const;
  const low = (i: 0 | 1) => ((axes[i] > 0 ? 0 : peer[i] * frontierSide) - half) * pitch;
  const high = (i: 0 | 1) => {
    const top = (peer[i] + 1) * frontierSide - half;
    return (axes[i] < 0 ? half : axes[i] > 0 ? top : Math.min(top, half)) * pitch;
  };
  const far = await withNativeContacts(
    {
      frame: siteFrame,
      covered: { min: [low(0), -32, low(1)], max: [high(0), 64, high(1)] },
      profile: { ...siteWalker, maxDistance: 16 },
      bodies,
    },
    (queries, { scene, domain }) => {
      let tick = 0;
      const current = () => ({ ...domain, tick });
      const controller = createGroundedTraversal(scene, current, siteWalker);
      try {
        return roundTrip(
          w,
          item,
          q,
          8,
          [0, 0],
          {
            current,
            controller,
            advance() {
              tick++;
            },
          },
          queries.ray,
        );
      } finally {
        controller.dispose();
      }
    },
  );
  expect(cold.head()).toBe(head);
  expect(far).toBe(ticks);
  return ticks;
}
