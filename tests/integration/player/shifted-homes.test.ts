import { assert, expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import {
  sitePose,
  siteRangeBehavior,
  type Cell,
  type SitePlan,
  type SitePlacement,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { fittedHomeCatalog } from "../../../apps/client/composition/site/fitted-home.edition";
import {
  loadShiftedHomes,
  shiftedHomesCatalog,
} from "../../../apps/client/composition/site/shifted-homes.edition";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import input from "../../../apps/client/player/examples/shifted-homes.json?raw";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { materializeSite, siteOutputBytes } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import { front, route, excursion, dirs } from "../settlement/site-footpath";

const signal = new AbortController().signal;

/** Recover the seat from the indexed, folded panel. Do not walk along
 * the parcel centre and then infer that the cut moved. The inner slab
 * coordinates come from the separate guest's actual floor batches. */
function visit(plan: SitePlan, mesh: SiteGeometry, item: SitePlacement) {
  const pose = sitePose(item, plan.cellSize),
    [dx, dz] = dirs[pose.turn],
    x = pose.x - (plan.cellSize * plan.size) / 2,
    z = pose.z - (plan.cellSize * plan.size) / 2;
  const floors = ["cell.bay2.floor.deck", "cell.core.floor.deck", "cell.bay0.floor.deck"];
  const parts = new Map(floors.map((id) => [id, { min: Infinity, max: -Infinity }]));
  let lo = Infinity,
    hi = -Infinity;
  for (const b of mesh.batches)
    for (const range of b.parts) {
      if (range.owner !== item.id) continue;
      const floor = parts.get(range.part);
      if (!floor && !/^front\.f0\.door\.leaf\.(?:wood|worn|dark)$/u.test(range.part)) continue;
      expect(siteRangeBehavior(b, range)).toMatchObject({ solid: true, opaque: true });
      for (let i = 3 * range.firstFace; i < 3 * (range.firstFace + range.faceCount); i++) {
        const index = 3 * Number(b.indices[i]);
        const u = Number(b.positions[index]) - x,
          v = Number(b.positions[index + 2]) - z;
        if (floor) {
          const d = u * dx + v * dz;
          floor.min = Math.min(floor.min, d);
          floor.max = Math.max(floor.max, d);
        } else {
          const a = u * dz - v * dx;
          lo = Math.min(lo, a);
          hi = Math.max(hi, a);
        }
      }
    }
  expect(hi - lo).toBeCloseTo(1.15 + 0.4 * item.style.richness, 5);
  const centre = lo - (hi - lo) / 2;
  expect(centre).toBeCloseTo(-0.217, 5);
  return [...parts].map(([part, bounds]) => {
    const at = (bounds.min + bounds.max) / 2;
    assert(Number.isFinite(at));
    const target: Cell = [x + dz * centre + dx * at, z - dx * centre + dz * at];
    return { part, target };
  });
}

it("reopens two distinct folded entrances from a generated street after importing and continuing a Player map", async () => {
  const { request, capability } = await rebindPlayerPreset(input);
  const { genesis } = await resolvePlayerCatalog(shiftedHomesCatalog, request);
  const old = await resolvePlayerCatalog(fittedHomeCatalog, request);
  expect(old.capability).toBe(
    authoringTools(site)?.find((t) => t.label === "Fitted dwelling")?.capability,
  );
  expect(authoringTools(capability)).toBeUndefined();
  for (const other of [site, old.capability])
    await expect(other.review(request, request.command)).rejects.toThrow();
  const checked = await capability.review(request, request.command);
  const fields = await capability.editFields?.recover(checked);
  assert(fields);
  const rebuilt = await capability.author(
    checked.seed,
    "4dde55a5-2a1c-40d9-a715-046b702a8822",
    fields,
  );
  const { metadata, authority } = await capability.admission(rebuilt);
  expect(metadata.lock).toBe(shiftedHomesCatalog);
  expect(metadata.packPin("built")?.version).toMatch(/^1\.1\.2-/u);
  expect(JSON.parse(await exportGenerationPreset(rebuilt.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );

  const first = new WorldJournal(genesis);
  const result = await (await installedWorldGeneration()).handle(first, checked.command, signal);
  assert(result.kind === "Committed", canonicalJson(result).slice(0, 360));
  expect(result.outcome.hash).toBe(checked.hash);
  const saved = await continueSaved(first.captureRootCheckpoint());
  expect(saved.capability).toBe(capability);
  const cold = saved.journal;
  expect(cold.head()).toMatchObject({ catalog: shiftedHomesCatalog, parent: { revision: 1 } });
  const kit = await loadShiftedHomes();
  expect(kit).not.toBe(await siteForLock(shiftedHomesCatalog));
  await expect(
    restoreSite(cold, undefined, await siteForLock(fittedHomeCatalog)),
  ).rejects.toThrow();
  const census = cold.snapshot();
  const tel = new Telemetry("test.shifted.homes", false),
    span = tel.start("doors.continue"),
    worker = transport(tel);
  try {
    for (const tier of ["far", "near"] as const) {
      const {
        request: resolved,
        plan,
        readback,
        edges,
      } = await restoreSite(cold, undefined, kit, undefined, {
        detail: tier,
        signal,
        maxBytes: siteOutputBytes,
      });
      const mesh = await materializeSite(
        worker.pool,
        resolved,
        plan,
        tel,
        tel.inject(span),
        signal,
        tier,
        cold.head().catalog,
        undefined,
        readback,
      );
      expect(worker.detached()).toBe(true);
      const one = (id: string) => {
        const role = plan.placed.find((item) => item.id === id);
        assert(role);
        return role;
      };
      const stop = one("stop"),
        a = one("porch"),
        b = one("study");
      expect(stop).toMatchObject({ form: "street-fixtures:WaitingSeats", turn: 3 });
      expect(a).toMatchObject({
        form: "built:OpenHouse",
        turn: 2,
        style: { period: 0.91, richness: 0.12 },
      });
      expect(b).toMatchObject({
        form: "built:OpenHouse",
        turn: 1,
        style: { period: 0.12, richness: 0.78 },
      });
      for (const [home, id] of [
        [a, "chest"],
        [b, "desk"],
      ] as const) {
        expect(one(id).bay?.owner).toBe(home.id);
        expect(edges).toContainEqual({
          from: result.outcome.bindings[home.id],
          to: result.outcome.bindings[id],
          relation: "site:servedBy",
        });
      }
      const firstRooms = visit(plan, mesh, a),
        lastRooms = visit(plan, mesh, b);
      if (tier !== "near") continue;
      const surfaces = await readSiteSurfaces(mesh, plan, signal);
      assert(surfaces);
      for (const id of ["stop", "desk", "chest"])
        expect(surfaces.contacts.some((c) => c.owner === id && c.indices.length > 0)).toBe(true);
      const start = front(stop),
        firstPath = route(plan, start, front(a)),
        lastPath = route(plan, front(a), front(b));
      const street = [...firstPath, ...lastPath];
      expect(street.length).toBeGreaterThan(20);
      // One start on the stop's road. Follow the actual solved pavements
      // before and after each visit. The file contains no track or waypoints.
      const ticks = await excursion(plan, surfaces, signal, start, 0, ({ point, move, pose }) => {
        const enter = (home: SitePlacement, rooms: ReturnType<typeof visit>) => {
          const streetPoint = point(front(home));
          const [dx] = dirs[home.turn];
          const first = rooms[0];
          assert(first);
          const line: Cell =
            dx === 0 ? [first.target[0], streetPoint[1]] : [streetPoint[0], first.target[1]];
          move(line);
          for (const { part, target } of rooms) {
            move(target);
            expect(pose().support).toBe("site:" + home.id);
            expect(surfaces.inspect(pose().centre, [0, -1, 0], 2)).toMatchObject({
              owner: home.id,
              part,
            });
          }
          for (const { target } of rooms.slice(0, -1).reverse()) move(target);
          move(line);
          move(streetPoint);
          expect(pose().support).toBe("survey:land");
        };
        for (const p of firstPath) move(point(p));
        enter(a, firstRooms);
        for (const p of lastPath) move(point(p));
        enter(b, lastRooms);
        for (const p of street.slice(0, -1).reverse()) move(point(p));
        move(point(start));
      });
      expect(ticks).toBeGreaterThan(1500);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info("Shifted homes", { ticks, stations: street.length });
    }
  } finally {
    worker.pool.dispose();
    span.end();
  }
  expect(cold.snapshot()).toStrictEqual(census);
}, 60000);
