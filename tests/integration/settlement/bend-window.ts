import { SurveyPigment } from "./survey-pigment";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { createHash } from "node:crypto";
import { Telemetry } from "@scenurgy/telemetry";
import { expect, assert } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  type SiteFrontier,
  frontierPacketBytes,
  frontierSide as side,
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
import { substrate, matchingFaces } from "./contour-measure";
import { bankFaces } from "./tributary-earth";
import { fingerprint } from "./wet-rim";

type Trial = Awaited<ReturnType<typeof survey>>;
type Page = { mesh: SiteGeometry; offset: Cell };

/** @param mesh - Whole block, not a list of predicted wet stations.
 * @param stage - Actual outward level before Float32 submission.
 * @returns Projected area in m² of dry bank faces exactly at water level.
 * Reject the original failure even if both owners agree on their seam. */
function flush(mesh: SiteGeometry, stage: number) {
  let area = 0;
  for (const b of mesh.batches) {
    const v = (i: number, k: number) => Number(b.positions[Number(b.indices[i]) * 3 + k]);
    for (const part of b.parts) {
      if (part.owner || part.part !== "bank") continue;
      for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i += 3) {
        if (![i, i + 1, i + 2].every((j) => v(j, 1) === Math.fround(stage))) continue;
        const dx = (j: number) => v(i + j, 0) - v(i, 0),
          dz = (j: number) => v(i + j, 2) - v(i, 2);
        area += Math.abs(dx(1) * dz(2) - dz(1) * dx(2)) / 2;
      }
    }
  }
  return area;
}

/** @param t - One restored survey and exact kit.
 * @param field - Signed source. @param q - Independently observed dry seam point.
 * @param sign - Direction to the sole wet neighbour across the quad.
 * @param other - Displaced alternate elevation which must NOT also support a body.
 * @returns A bounded native proof over the actual near and far submissions. */
export async function bendWindow(
  t: Trial,
  field: SiteFrontier,
  q: Cell,
  sign: number,
  other: number,
) {
  const { plan, request, kit, cold } = t,
    pitch = plan.cellSize;
  const centre: Cell = [Math.floor(q[0] / side), Math.floor(q[1] / side)];
  const address = (k: number): Cell => [centre[0] + (k % 5) - 2, centre[1] + Math.floor(k / 5) - 2];
  const home = (i: 0 | 1) => (q[i] - centre[i] * side - (side - 1) * 0.5) * pitch;
  const wet = field.sample(q[0] + sign, q[1] + sign),
    dry = field.sample(...q);
  assert(wet.water && wet.port && !dry.water);
  const log = new Telemetry("test.bend", false),
    span = log.start("window");
  const primary = transport(log, kit),
    reverse = transport(log, kit);
  const signal = new AbortController().signal;
  const near: Page[] = [],
    far: Page[] = [];
  const archive = new SurveyPigment(),
    sheet = createHash("sha256"),
    streets = createHash("sha256");
  let done = false,
    peak = 0,
    area = 0,
    streetPages = 0,
    roadProbes = 0,
    wetProbes = 0,
    maxError = 0;
  try {
    const open = (service: typeof primary) =>
      openFrontierReader(service.pool, request, field, log, log.inject(span), kit.metadata.lock);
    const read = await open(primary),
      back = await open(reverse);
    for (let k = 0; k < 25; k++) {
      const page = address(k),
        offset: Cell = [(page[0] - centre[0]) * side * pitch, (page[1] - centre[1]) * side * pitch];
      const mesh = (await read(page, signal)).geometry,
        coarse = buildFrontierBlock(field, page, "far").geometry;
      assert(mesh && coarse);
      const surfaces = await readSiteSurfaces(
        mesh,
        { size: side, cellSize: pitch, placed: [] },
        signal,
      );
      const body = surfaces?.contacts[0];
      assert(body && surfaces);
      // Independently confirm both optical classifications in page-local
      // space. A reflected water sheet must not become an invisible floor.
      for (const d of [0, sign]) {
        const u = q[0] + d - page[0] * side,
          v = q[1] + d - page[1] * side;
        if (u < 0 || u >= side || v < 0 || v >= side) continue;
        const local = (s: number) => (s - (side - 1) * 0.5) * pitch;
        const h = d === 0 ? dry.y : wet.y;
        const picked = surfaces.inspect([local(u), h + 0.04, local(v)], [0, -1, 0], 0.08);
        assert(picked && picked.owner === null);
        expect(d === 0 ? ["ground", "bank"] : ["water", "shallows"]).toContain(picked.part);
      }
      const fine = substrate(mesh),
        low = substrate(coarse);
      for (const land of [fine, low]) expect(matchingFaces(land, body)).toBe(land.facets.length);
      expect(fine.ground).toBe(low.ground);
      expect(fine.fixed).toBe(low.fixed);
      // Hash the ENTIRE road-bearing page, including non-road surfaces,
      // station cover, ownership and neighbouring normal contributions.
      const paved = mesh.batches.some((b) => b.parts.some((p) => p.part === "path"));
      if (paved) {
        streetPages++;
        streets.update(page.join(":"));
      }
      for (const source of [mesh, coarse]) {
        const stamp = fingerprint(source);
        archive.page(source);
        if (paved) streets.update(stamp);
        sheet.update(
          fingerprint({ ...source, batches: source.batches.filter((b) => b.material === "water") }),
        );
      }
      area += flush(mesh, wet.y);
      peak = Math.max(
        peak,
        frontierPacketBytes(mesh) + body.positions.byteLength + body.indices.byteLength,
      );
      near.push({ mesh, offset });
      far.push({ mesh: coarse, offset });
    }
    for (let k = 24; k >= 0; k--) {
      const otherNear = (await back(address(k), signal)).geometry,
        otherFar = buildFrontierBlock(field, address(k), "far").geometry;
      const a = near[k],
        b = far[k];
      assert(otherNear && otherFar && a && b);
      expect(fingerprint(otherNear)).toBe(fingerprint(a.mesh));
      expect(fingerprint(otherFar)).toBe(fingerprint(b.mesh));
    }
    expect(primary.detached() && reverse.detached()).toBe(true);
    expect(peak).toBeLessThan(1536 * 1024);
    const intervals = wetJoins(near, pitch);
    expect(intervals).toBeGreaterThan(4);
    expect(wetJoins(far, pitch)).toBe(intervals);
    for (const pages of [near, far]) {
      const hits = bankFaces(
        q,
        pitch,
        new Map(pages.map(({ mesh }, i) => [address(i).join(":"), mesh])),
      );
      expect(new Set(hits.map((h) => h.owner)).size).toBe(2);
      for (const p of hits) expect(p.y).toBeCloseTo(dry.y, 5);
    }
    const top = projection(near, pitch);
    // Sample the actual indexed diagonal in metres relative to wet datum.
    // Its wet classification must stay fixed independently of owner order.
    const section = Array.from({ length: 193 }, (_, k) => {
      const d = (sign * pitch * k) / 192,
        point = top(home(0) + d, home(1) + d);
      assert(point);
      return { y: point.y - wet.y, part: point.part };
    });
    const head = cold.head();
    await native(async (scene, physics) => {
      const base = await prepareFrontierSolids(scene, field, t.near.mesh, signal),
        leases: FrontierSolids[] = [];
      const contacts = frontierContacts(scene, field, base, () => cold.head() === head);
      try {
        for (const [i, page] of near.entries())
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
        roadProbes = ready.roads;
        wetProbes = ready.water;
        expect(wetProbes).toBeGreaterThan(8);
        const { ground, shift } = ready,
          current = () => ground.current();
        const ray = createSolidRayQuery(scene, current, 1, siteWalker.endpointError);
        // Query the exact corner, its two separately cooked owners, an incident
        // triangle on the way to water and, separately, the open water column.
        const owners = new Set<string>();
        for (const d of [0, -0.08, 0.08, sign * 0.4 * pitch, sign * pitch]) {
          const x = home(0) + d,
            z = home(1) + d;
          const point = top(x, z);
          assert(point);
          const probe = (y: number) =>
            ray({
              ...current(),
              from: [x + shift[0], y + 0.05, z + shift[1]],
              to: [x + shift[0], y - 0.05, z + shift[1]],
            });
          const hit = probe(point.y);
          assert(hit.kind !== "Incomplete");
          const { frame, tick, epoch } = current();
          expect(hit.stamp).toEqual({ frame, tick, epoch });
          if (d === sign * pitch) {
            expect(["water", "shallows"]).toContain(point.part);
            expect(point.y).toBeCloseTo(wet.y, 5);
            expect(hit.kind).toBe("Miss");
            continue;
          }
          expect(["ground", "bank"]).toContain(point.part);
          assert(hit.kind === "Hit");
          maxError = Math.max(maxError, Math.abs(hit.position[1] - point.y));
          if (d === 0) expect(probe(other).kind).toBe("Miss");
          if (Math.abs(d) === 0.08) owners.add(hit.owner);
        }
        expect(owners.size).toBe(2);
        expect(maxError).toBeLessThan(0.004);
      } finally {
        contacts.dispose();
        for (const row of leases) row.dispose();
        base.dispose();
      }
      expect(physics.getBodies()).toHaveLength(0);
    });
    done = true;
    return {
      section,
      archive: archive.finish(),
      sheet: sheet.digest("hex"),
      area,
      peak,
      intervals,
      wetProbes,
      streetPages,
      roadProbes,
      streets: streets.digest("hex"),
      maxError,
    };
  } finally {
    primary.pool.dispose();
    reverse.pool.dispose();
    log.finish(span, done ? "ok" : "error");
  }
}
