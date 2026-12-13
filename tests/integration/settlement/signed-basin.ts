import { surveyPigment } from "./survey-pigment";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Telemetry } from "@scenurgy/telemetry";
import { expect, assert } from "vitest";
import { type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  type SiteFrontier,
  frontierPacketBytes,
  frontierSide,
  buildFrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import { native } from "../physics/static-contact-scene";
import { transport } from "../assets/site-transport";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { type survey } from "./forest-work";
import { projection } from "./slope-evidence";
import { wetJoins } from "./slope-range";
import { minerals } from "./mineral-read";
import { substrate, matchingFaces } from "./contour-measure";
import { fingerprint } from "./wet-rim";

type Page = { mesh: SiteGeometry; offset: Cell };
// Measured on the previous unmodified solver, also retaining the
// independent far projections around the river / road seam.
const priorFar = new Map([
  [
    "-22470:1",
    "3669253d1328ad11d5f81465abce483e740d914750081a6a5ab4d2db8b744d0c:876e4d959f95b03c02ba546110067959ed7c8508d09972ee91634a997ada5fc1",
  ],
  [
    "-22469:1",
    "9d82213ef84db3cd59f228d37ef3df2724bc96db2a6cb6f625e03f3509c820fe:318ed11ef807c1b616ff3602b165925668c731b31bea5658079719e8053d8268",
  ],
  [
    "-22470:2",
    "a225dc321ab4afbcaa753e06c96dbf751c855527a0e3c4bad0060528a4c11602:121087c017655c6808e6753205f132ee64fe67e86430d1729d56c618cdeb4645",
  ],
  [
    "-22469:2",
    "b63efeb1ca93ac9bae20447049c3880c6dde57ed843df15f492b5c650aef7717:972adbe07cad7e031292ae49e0be3007ca4dff1f82dc9d4a8b4896f25d77cf05",
  ],
]);
const prior = new Map([
  [
    "-22470:1",
    "de1e9d6a1162fd26218499b213a23eb305a9bd9ccd704069ee03f22f9851bf4c:1a27295cfc14a69fa069613eff06904444b1cbb922ff7ff8741011df8f0e431f",
  ],
  [
    "-22469:1",
    "bd603538abb1ca80b7d7daaf608a6f3504f37d4c9302d419ada28fb448a52731:c821452856c06e119c58d78e9c5e115b7ab57541719db6e5667a566238a55e8b",
  ],
  [
    "-22470:2",
    "ebf6fd98ad861c04b27376253bbe4b1939d245861adbf14a8787e8eebb143896:0a3f2c09a80b276e02f03acc63cbdd4d4c3db44b6350cd727f5acff8d5540125",
  ],
  [
    "-22469:2",
    "016f8b79aed11d9254654ca972561651076a1e3f8be9728981bdcba1fe2d68bf:d09957847effbab0153a20341c49567142919807f2ec4c0884a383297e7729d5",
  ],
]);
/** @param source - Exactly recovered local survey.
 * @param field - Independently accepted frontier carrying its terrain authority.
 * @param centre - Signed window, not a retained cave address.
 * @returns Measurements in the maintained 5x5 native window. The distant
 * walker is spawned once here; it does not walk hundreds of kilometres
 * between the retained and remote probes or acquire a teleport permit. */
export async function signedBasin(
  source: Awaited<ReturnType<typeof survey>>,
  field: SiteFrontier,
  centre: Cell,
) {
  const { plan, request, kit, cold } = source,
    pitch = plan.cellSize;
  const log = new Telemetry("test.signed-basin", false),
    span = log.start("window");
  const primary = transport(log, kit),
    reverse = transport(log, kit);
  const signal = new AbortController().signal;
  const pages: Page[] = [],
    distant: Page[] = [];
  let trees = 0,
    rocks = 0,
    peak = 0,
    ticks = 0;
  const species = new Set<string>();
  let done = false;
  try {
    const open = (service: typeof primary) =>
      openFrontierReader(service.pool, request, field, log, log.inject(span), kit.metadata.lock);
    const read = await open(primary),
      back = await open(reverse);
    const address = (k: number): Cell => [
      centre[0] + (k % 5) - 2,
      centre[1] + Math.floor(k / 5) - 2,
    ];
    // The order of first use cannot confer authority. Compare the complete
    // native packet, including non-collision vegetation and per-part ranges.
    for (let k = 0; k < 25; k++) {
      const cell = address(k);
      const offset: Cell = [
        (cell[0] - centre[0]) * frontierSide * pitch,
        (cell[1] - centre[1]) * frontierSide * pitch,
      ];
      const mesh = (await read(cell, signal)).geometry,
        far = buildFrontierBlock(field, cell, "far").geometry;
      assert(mesh && far);
      expect(mesh.owners).toEqual([]);
      const archived = prior.get(cell.join(":"));
      if (archived) {
        expect(surveyPigment(mesh)).toBe(archived);
        expect(surveyPigment(far)).toBe(priorFar.get(cell.join(":")));
      }
      const surfaces = await readSiteSurfaces(
        mesh,
        { size: frontierSide, cellSize: pitch, placed: [] },
        signal,
      );
      const solid = surfaces?.contacts[0];
      assert(solid);
      const land = substrate(mesh),
        coarse = substrate(far);
      expect(matchingFaces(land, solid)).toBe(land.facets.length);
      expect(matchingFaces(coarse, solid)).toBe(coarse.facets.length);
      expect(land.ground).toBe(coarse.ground);
      for (const id of land.feet.keys()) species.add(id.split(":")[3] ?? "");
      trees += land.feet.size;
      rocks += minerals(mesh, solid).size;
      peak = Math.max(
        peak,
        frontierPacketBytes(mesh) + solid.positions.byteLength + solid.indices.byteLength,
      );
      pages.push({ mesh, offset });
      distant.push({ mesh: far, offset });
    }
    for (let k = 24; k >= 0; k--) {
      const replay = (await back(address(k), signal)).geometry,
        first = pages[k]?.mesh;
      assert(replay && first);
      expect(fingerprint(replay)).toBe(fingerprint(first));
    }
    for (const service of [primary, reverse]) {
      expect(service.detached()).toBe(true);
      // A cold source miss has a zero-byte acknowledgement; never
      // count it as another authored page.
      expect(service.packets.filter((bytes) => bytes > 0)).toHaveLength(25);
    }
    const shoreline = wetJoins(pages, pitch);
    expect(wetJoins(distant, pitch)).toBe(shoreline);
    expect(shoreline).toBeGreaterThan(4);
    expect(peak).toBeLessThan(1536 * 1024);
    expect(trees).toBeGreaterThan(500);
    expect(species.size).toBeGreaterThan(2);
    expect(rocks).toBeGreaterThan(30);
    const top = projection(pages, pitch);
    const road = field.ports.find((p) => p.kind === "road" && p.out[0] === -1);
    const river = field.ports.find((p) => p.kind === "river" && p.out[0] === -1);
    assert(road && river);
    const zAt = (row: number) => (row + 0.5 - (centre[1] + 0.5) * frontierSide) * pitch;
    const seam = (-0.5 * frontierSide + 0.5) * pitch,
      wet = zAt(river.at[1]),
      dry = zAt(road.at[1]);
    const head = cold.head();
    await native(async (scene, physics) => {
      const base = await prepareFrontierSolids(scene, field, source.near.mesh, signal);
      const leases: FrontierSolids[] = [];
      const contacts = frontierContacts(scene, field, base, () => cold.head() === head);
      try {
        for (const [i, page] of pages.entries())
          leases.push(
            await prepareFrontierSolids(
              scene,
              field,
              page.mesh,
              signal,
              address(i),
              undefined,
              1536 * 1024 - frontierPacketBytes(page.mesh),
            ),
          );
        expect(contacts.admit(centre, leases), contacts.rejection).toBe(true);
        const ready = contacts.ready;
        assert(ready);
        expect(ready.premises).toBe(0);
        expect(ready.water).toBeGreaterThan(8);
        expect(ready.roads).toBeGreaterThan(8);
        const { ground, shift } = ready;
        const current = () => ground.current();
        const ray = createSolidRayQuery(scene, current, 1, siteWalker.endpointError);
        for (const dx of [-0.08, 0.08]) {
          const y = top(seam + dx, wet);
          assert(y);
          expect(["water", "shallows", "cascade"]).toContain(y.part);
          const x = seam + dx + shift[0],
            z = wet + shift[1];
          expect(ray({ ...current(), from: [x, y.y + 0.15, z], to: [x, y.y - 0.15, z] }).kind).toBe(
            "Miss",
          );
        }
        // Pavement belongs to half-station panels, not to the quad rim.
        // The walk crosses both owners and returns on the same, uninterrupted lease.
        const x0 = (-frontierSide / 2 - 1) * pitch + shift[0],
          z0 = dry + shift[1];
        const ticksPerLeg = Math.round((2 * pitch) / siteWalker.stepMetres);
        expect(ground.controller.reset(current(), [x0, road.y + 1.15, z0]).kind).toBe("Placed");
        const start = ground.controller.snapshot();
        assert(start);
        const owner = (i: number) =>
          ["frontier", centre[0] + i, Math.floor(road.at[1] / frontierSide)].join(":");
        expect(start.support).toBe(owner(-1));
        for (const direction of [1, -1]) {
          for (let j = 0; j < ticksPerLeg; j++) {
            ground.advance();
            ticks++;
            const move = ground.controller.step(current(), [direction, 0]);
            if (move.kind !== "Moved")
              throw Error("Blocked signed towpath: " + JSON.stringify(move));
          }
          expect(ground.controller.snapshot()?.support).toBe(owner(direction === 1 ? 0 : -1));
        }
        const end = ground.controller.snapshot();
        assert(end);
        expect(
          Math.hypot(start.centre[0] - end.centre[0], start.centre[2] - end.centre[2]),
        ).toBeLessThan(0.001);
        expect(current().tick).toBe(ticks);
      } finally {
        contacts.dispose();
        for (const row of leases) row.dispose();
        base.dispose();
      }
      expect(physics.getBodies()).toHaveLength(0);
    });
    done = true;
    return { trees, species: species.size, rocks, peak, ticks, shoreline };
  } finally {
    primary.pool.dispose();
    reverse.pool.dispose();
    log.finish(span, done ? "ok" : "error");
  }
}
