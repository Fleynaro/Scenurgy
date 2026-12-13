import { surveyPigment, SurveyPigment } from "../settlement/survey-pigment";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Telemetry } from "@scenurgy/telemetry";
import type { Cell, SiteGeometry, SitePlan, SiteSketch } from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  frontierOrigin,
  frontierSide,
  buildFrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  contourSitePack,
  seatedSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { expect, it } from "vitest";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { substrate } from "../settlement/contour-measure";
import { fingerprint } from "../settlement/wet-rim";
import { survey } from "../settlement/forest-work";
import { publish } from "./montane-author";
import { census } from "./nature-census";
import { basinBrief } from "./p20-basin-input";
import { collectRim, fixed } from "./p20-basin-edges";
import { verifyCollars, verifyRing } from "./p20-basin-ring";
import { probeNature } from "./p20-nature-probe";

const signal = new AbortController().signal;
// Captured with the released 1.8 Standard reader, before changing any seat.
// The ring includes every signed page in row-major order, both LODs per page.
const briefs = [
  {
    seed: 356093,
    sketch: basinBrief(0.8, 4.25, 36.8),
    near: "bde7bed39f126cbd2074ba09003cb21b7e32a094b1a04f92d50137f7e838cbe8:9a6bcb669003a6e757f4a08c137a41984a3f1018055bb2dcd3065021cc34cd34",
    far: "731835c308aacda0e90b12df4713c859fcf750d11944a002ad89310a8a711702:fed1fe6e97680255743fbb2df9da8e9fbbfe8c966598196231733383e4f890cc",
    ring: "5a1989009e4df29395fe47a6e7f45faf95beffced3bb027a8ad6bbf66eb47a1e:b0cd071bdf4cfa8e2112e11cf2719694be46f7321ced4572c462ecf7a4313c61",
  },
  {
    seed: 975041,
    sketch: basinBrief(0.59, 3.73, 31.4),
    near: "f0c4e6692befae311556e6eb846b4c6b5672ed9d81b064dab4c4c4eb9490cc73:dd6eac69f1e0e585e11853b965594a0375e164eb4a05c95c729ed13827046fb0",
    far: "4c1c3c80824811894112adc5b3d82814dc0e6eddcd5d9e39a01a94c1e09c4317:3e1bc6dcc6b7a151025d119e5d8e8ca11eff5fd8e9aa78f0121be31d0c080c23",
    ring: "e0cd437c2bd8bb258c19ad161f0866e691fbc7058810813e49e47386d6b2079a:a20ce5c1fd8934c7400dd3157d8804f98774cbf72806aa2c58f5624f1343f767",
  },
];

/** @param plan - Reopened stations. @param sketch - Original sparse constraints.
 * Verify the two basins stayed inside their independent convex outlines
 * and that the forest touches the requested one, not merely some water. */
function checkBasins(plan: SitePlan, sketch: SiteSketch) {
  expect(plan.lakes).toHaveLength(2);
  for (const [i, lake] of plan.lakes.entries()) {
    const loop = sketch.zones?.[i]?.vertices;
    if (!loop || !lake.length) throw Error("Missing basin");
    for (const [x, z] of lake) {
      for (const [index, [u, v]] of loop.entries()) {
        const b = loop[(index + 1) % loop.length];
        if (!b || (x + 0.5 - u) * (b[1] - v) > (z + 0.5 - v) * (b[0] - u))
          throw Error("Unlicensed lake cell");
      }
    }
  }
  for (const patch of plan.patches ?? []) {
    expect(patch.cells.length).toBe(sketch.features?.find((f) => f.id === patch.id)?.area);
    if (patch.id === "timber")
      expect(
        patch.cells.some((k) =>
          plan.lakes[0]?.some(
            ([x, z]) => Math.hypot((k % plan.size) - x, Math.floor(k / plan.size) - z) <= 2,
          ),
        ),
      ).toBe(true);
  }
  expect(plan.patches).toHaveLength(3);
  expect(plan.tiles[20 + 3 * plan.size]).toMatchObject({
    y: 0.94 * sketch.relief,
    vegetation: 0,
    rock: 0.88,
  });
  expect(plan.tiles[12 + 11 * plan.size]).toMatchObject({ water: false, vegetation: 0, rock: 0 });
  expect(plan.tiles[17 * plan.size]?.vegetation).toBe(0.93);
  expect(plan.tiles[7 + 24 * plan.size]?.vegetation).toBe(0.09);
}

it.each(briefs)(
  "recovers two mountain lakes and mixed Nature from the public author, seed $seed",
  async (witness) => {
    const { plan, kit, request } = await publish(witness.seed, witness.sketch);
    checkBasins(plan, witness.sketch);
    const log = new Telemetry("test.basin", false),
      span = log.start("basin.cold"),
      worker = transport(log);
    let ok = false;
    try {
      const tier = (detail: "near" | "far") =>
        materializeSite(
          worker.pool,
          request,
          plan,
          log,
          log.inject(span),
          signal,
          detail,
          kit.metadata.lock,
        );
      const far = await tier("far"),
        near = await tier("near"),
        land = substrate(near);
      expect(surveyPigment(near)).toBe(witness.near);
      expect(surveyPigment(far)).toBe(witness.far);
      const { stations } = census(near, plan);
      expect(stations).toEqual(census(far, plan).stations);
      expect(stations.size).toBeGreaterThan(0.7 * plan.size ** 2);
      const slopes = land.facets.map(({ a, b, c }) => {
        const n = Vector3.Cross(b.subtract(a), c.subtract(a));
        return Math.hypot(n.x, n.z) / n.y;
      });
      const surface = land.facets.flatMap(({ a, b, c }) => [a.y, b.y, c.y]);
      // Measure steep and gentle ground in the actual slope distribution,
      // not just maximum relief or the two extreme vertices of a lake cut.
      expect(slopes.filter((v) => v < 0.12).length).toBeGreaterThan(slopes.length * 0.2);
      expect(slopes.filter((v) => v > 1).length).toBeGreaterThan(slopes.length * 0.2);
      expect(Math.max(...surface) - Math.min(...surface)).toBeGreaterThan(25);
      expect(await probeNature(plan, near, [12, 11])).toBe(6);
      expect(worker.detached()).toBe(true);
      ok = true;
    } finally {
      worker.pool.dispose();
      log.finish(span, ok ? "ok" : "error");
    }
  },
  40000,
);

it.each(briefs)(
  "seats signed residents on every half-line without reissuing old ground, seed $seed",
  async (witness) => {
    const prior = await survey(witness.seed, witness.sketch, contourSitePack);
    const { plan, kit, request, near, far, cold, contact } = await survey(
      witness.seed,
      witness.sketch,
      seatedSitePack,
    );
    expect(prior.plan).toEqual(plan);
    expect(prior.kit.metadata.lock).not.toBe(kit.metadata.lock);
    await expect(restoreSite(prior.cold, undefined, kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(cold, undefined, prior.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    expect(surveyPigment(near.mesh)).toBe(witness.near);
    expect(surveyPigment(far.mesh)).toBe(witness.far);
    expect(prior.contact).toBe(contact);
    const source = planSiteFrontier(request, plan, kit.stock, kit);
    const before = planSiteFrontier(prior.request, prior.plan, prior.kit.stock, prior.kit);
    if (source.kind !== "Planned" || before.kind !== "Planned")
      throw Error("Unlinked signed stock");
    const log = new Telemetry("test.basin", false),
      span = log.start("basin.ring"),
      trace = log.inject(span),
      worker = transport(log, kit);
    let ok = false;
    try {
      // Try an authentic archived survey ticket against a worker with only
      // the newer signed seat installed. The survey plan itself is identical.
      const wrong = await openFrontierReader(
        worker.pool,
        prior.request,
        before,
        log,
        trace,
        prior.kit.metadata.lock,
      );
      await expect(wrong([-1, 0], signal)).rejects.toThrow();
      expect(worker.packets).toHaveLength(0);
      const read = await openFrontierReader(
        worker.pool,
        request,
        source,
        log,
        trace,
        kit.metadata.lock,
      );
      const pages = new Map([["survey:land", substrate(near.mesh)]]),
        fars = new Map([["survey:land", substrate(far.mesh)]]),
        packets = new Map<string, SiteGeometry>();
      const prev = new Map(pages.get("survey:land")?.feet),
        prevFar = new Map(fars.get("survey:land")?.feet);
      const home = new Map<string, string>(),
        rim = new Map<string, string>();
      collectRim(plan, near.mesh, home);
      const cells: Cell[] = [];
      const hash = new SurveyPigment();
      for (let j = -1; j <= 3; j++)
        for (let i = -1; i <= 3; i++)
          if (i === -1 || i === 3 || j === -1 || j === 3) cells.push([i, j]);
      for (const cell of cells) {
        const { geometry } = await read(cell, signal);
        if (!geometry) throw Error("No signed geometry");
        const offset = frontierOrigin(plan, cell),
          page = substrate(geometry, ...offset);
        const owner = "frontier:" + cell.join(":");
        collectRim(plan, geometry, rim, offset);
        pages.set(owner, page);
        packets.set(owner, geometry);
        const previous = buildFrontierBlock(before, cell).geometry,
          previousFar = buildFrontierBlock(before, cell, "far").geometry;
        const distant = buildFrontierBlock(source, cell, "far").geometry;
        if (!previous || !previousFar || !distant) throw Error("Missing archived station");
        const old = substrate(previous, ...offset),
          oldFar = substrate(previousFar, ...offset),
          coarse = substrate(distant, ...offset);
        fars.set(owner, coarse);
        for (const [key, point] of old.feet) prev.set(key, point);
        for (const [key, point] of oldFar.feet) prevFar.set(key, point);
        hash.page(previous).page(previousFar);
        expect(page.ground).toBe(old.ground);
        expect(page.fixed).toBe(old.fixed);
        expect(page.ground).toBe(coarse.ground);
        expect(coarse.fixed).toBe(oldFar.fixed);
        expect(fixed(geometry)).toBe(fixed(previous));
        expect(fixed(distant)).toBe(fixed(previousFar));
        const support = await readSiteSurfaces(
          geometry,
          { size: frontierSide, cellSize: plan.cellSize, placed: [] },
          signal,
        );
        if (!support) throw Error("Missing signed support");
        const paid =
          frontierPacketBytes(geometry) +
          support.contacts.reduce((s, c) => s + c.positions.byteLength + c.indices.byteLength, 0);
        expect(paid).toBeLessThanOrEqual(1536 * 1024);
      }
      expect(hash.finish()).toBe(witness.ring);
      // Independent reverse-order construction must not depend on the worker
      // having already received or retained another page's draw packet.
      for (const cell of cells.reverse()) {
        const mesh = buildFrontierBlock(source, cell).geometry,
          sent = packets.get("frontier:" + cell.join(":"));
        if (!mesh || !sent) throw Error("Missing page");
        expect(fingerprint(mesh)).toBe(fingerprint(sent));
      }
      expect(home.size).toBe(4 * (plan.size + 1));
      expect(rim).toEqual(home);
      expect(worker.detached()).toBe(true);
      const samples = verifyCollars(pages, prev);
      verifyCollars(fars, prevFar);
      await verifyRing(source, near.mesh, packets, samples);
      ok = true;
    } finally {
      worker.pool.dispose();
      log.finish(span, ok ? "ok" : "error");
    }
  },
  45000,
);
