import { parseDurableId } from "@scenurgy/contracts";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { readTerraceScene } from "../../../apps/client/player/capabilities/terrace-contacts";
import {
  activateStaticContacts,
  retainedStaticContactPin,
} from "../../../apps/client/physics/static-contacts";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { GroundPose } from "../../../apps/client/physics/traversal";
import { present, checkIdentity, physical } from "./terrace-display";
import { native } from "./static-contact-scene";

const actor = {
  height: 1.8,
  radius: 0.35,
  stepMetres: 0.1,
  maxGrade: 0.5,
  skinMetres: 0.02,
  groundSearchMetres: 0.3,
  endpointError: 1e-5,
};

async function stock(seed: string, entry: string, length: string) {
  const option = playerCapabilities.find((c) => c.id === "terraces");
  if (!option) throw Error("Missing installed terrace profile");
  const lifetime = new AbortController();
  const fields = new Map(option.parameters.map((p) => [p.id, p.initial]));
  fields.set("terrace-access", entry).set("terrace-length", length);
  const reviewed = await option.author(seed, crypto.randomUUID(), fields);
  const journal = new WorldJournal(await option.genesis(reviewed));
  const registry = await installedWorldGeneration();
  const result = await registry.handle(journal, reviewed.command, lifetime.signal);
  expect(result.kind).toBe("Committed");
  const warm = await readTerraceScene(journal, lifetime.signal);
  if (!warm?.access) throw Error("No active warm directory");
  const receipt = structuredClone(journal.captureRootCheckpoint());
  const recipient = await resolvePlayerCatalog(receipt.head.catalog, reviewed);
  const cold = WorldJournal.recover(recipient.genesis, receipt).fork(
    parseDurableId("player:continue", ""),
  );
  const read = await readTerraceScene(cold, lifetime.signal);
  if (!read?.access) throw Error("Missing contacts on actual cold continuation");
  expect(read.access.witness).toBe(warm.access.witness);
  expect(read.access.grant.pins).toEqual(warm.access.grant.pins);
  const { access, district } = read;
  const t = district.transfers?.[0];
  const target = district.parts.find((p) => p.physical.run?.cut);
  if (!target?.offer.owner || !target.physical.run) throw Error("No measured rock mouth");
  const body = cold.read().asset(target.offer.owner);
  if (!body) throw Error("Missing cold binding");
  // Public SDK-local pin rules have not been relaxed for translated placements.
  expect(() => retainedStaticContactPin(body)).toThrow();
  return {
    lifetime,
    access,
    warm,
    journal,
    cold,
    district,
    t,
    rock: target.offer.owner,
    run: target.physical.run,
  };
}

it.each([
  { seed: "42769", entry: "Upper floor (+1.75 m)", length: "4" },
  { seed: "70032", entry: "Upper floor (−4.50 m)", length: "8" },
  { seed: "31632", entry: "Street level", length: "3.5" },
])(
  "walks from the cold $entry approach into the covered approach and back in one verified native lease",
  async ({ seed, entry, length }) => {
    const { lifetime, access, warm, journal, cold, district, t, rock, run } = await stock(
      seed,
      entry,
      length,
    );
    const { grant, stairs } = access;
    expect(grant.pins).toHaveLength(entry === "Street level" ? 3 : 5);
    let warmPin = "",
      warmTriangles = 0;
    await native(async (scene) => {
      const original = present(scene, journal, warm.district);
      const initial = await original.open(lifetime.signal);
      if (!initial) throw Error("No warm sheet");
      original.optical();
      let requested = true;
      const dropped = initial.select("patches", () => requested);
      requested = false;
      const outgoing = original.mesh.geometry;
      expect(await dropped).toBe(false);
      expect(initial.read()?.tier).toBe("cells");
      expect(original.mesh.geometry === outgoing).toBe(true);
      expect(initial.stats()).toMatchObject({ units: 1, leases: 1 });
      expect(await initial.select("patches")).toBe(true);
      original.optical();
      warmPin = initial.pin;
      warmTriangles = original.mesh.getTotalIndices() / 3;
      initial.dispose();
      expect(initial.current()).toBe(false);
    });
    await native(async (scene, engine) => {
      const view = present(scene, cold, district);
      const display = await view.open(lifetime.signal);
      if (!display) throw Error("No cold sheet");
      expect(display.pin).not.toBe(warmPin);
      expect(display.owner).toBe(rock);
      let tick = grant.tick;
      const lease = await activateStaticContacts(
        scene,
        grant,
        access.candidates,
        () => (access.current() ? { ...grant, tick } : undefined),
        { signal: lifetime.signal },
      );
      if (lease.kind !== "Activated") throw Error("No native lease");
      expect(engine.getBodies()).toHaveLength(grant.pins.length);
      const controller = createGroundedTraversal(scene, lease.current, actor, undefined, stairs);
      try {
        const reset = controller.reset(lease.current(), access.start);
        expect(reset).toMatchObject({ kind: "Placed", pose: { support: access.startOwner } });
        const pose = (): GroundPose => {
          const p = controller.snapshot();
          if (!p) throw Error("Dropped a grounded stance");
          return p;
        };
        const start = pose();
        let rises = 0,
          drops = 0;
        const move = (axis: 0 | 2, distance: number) => {
          tick++;
          const amplitude = Math.max(-1, Math.min(1, distance / actor.stepMetres));
          return controller.step(lease.current(), axis === 0 ? [amplitude, 0] : [0, amplitude]);
        };
        // Input distances, not a sequence of resets or detached probe chords.
        function to(axis: 0 | 2, value: number) {
          for (let i = 0; i < 280; i++) {
            const before = pose(),
              left = value - before.centre[axis];
            if (Math.abs(left) < 0.00005) return;
            const r = move(axis, left);
            if (r.kind === "Idle") continue;
            if (r.kind !== "Moved") throw Error(JSON.stringify({ axis, value, before, r }));
            const rise = r.pose.centre[1] - before.centre[1];
            if (Math.abs(rise) > 0.01) {
              expect(Math.abs(rise)).toBeCloseTo(0.1875, 4);
              if (rise > 0) rises++;
              else drops++;
            }
          }
          throw Error(
            "Unreachable measured destination " + JSON.stringify({ axis, value, pose: pose() }),
          );
        }
        const same = checkIdentity(scene, engine, lease.current, view, display);
        same();
        const change = async (tier: "cells" | "patches", cross?: number) => {
          const old = view.mesh.geometry;
          const pending = display.select(tier);
          // Several real movements under the outgoing buffers while a new
          // lease is in flight. The publication must not reset the pose.
          if (cross !== undefined) to(0, cross);
          const held = pose();
          expect(view.mesh.geometry === old).toBe(true);
          expect(await pending).toBe(true);
          expect(pose()).toBe(held);
          expect(old?.isDisposed()).toBe(true);
          expect(display.read()?.tier).toBe(tier);
          if (tier === "patches") expect(display.read()?.triangles).toBe(warmTriangles);
          same();
        };
        await change("patches");
        if (t) {
          to(0, t.thresholdMm[0] / 1000 + 2);
          to(2, t.landingMm[2] / 1000);
          to(0, t.landingMm[0] / 1000);
          expect(rises).toBe(16);
          expect(pose().support).toBe(t.shell);
          to(2, t.departureMm[2] / 1000);
        }
        to(0, view.x - 0.15);
        await change("cells", view.x + 0.15);
        to(0, view.gate - 0.15);
        await change("patches", view.gate + 0.15);
        expect(pose().support).toBe(rock);
        to(0, run.end / 1000 - 0.25);
        expect(pose().support).toBe(rock);
        // A real wall stops the entire capsule. Missing residency or a failed
        // query is not valid evidence that the underground destination is sealed.
        for (let i = 0; i < 24; i++) {
          const r = move(0, 0.1);
          if (r.kind === "Moved") continue;
          expect(r).toMatchObject({ kind: "Blocked", reason: "obstacle", owner: rock });
          break;
        }
        expect(move(0, 0.1)).toMatchObject({ kind: "Blocked", reason: "obstacle", owner: rock });
        to(0, view.gate + 0.15);
        await change("cells", view.gate - 0.15);
        if (t) {
          to(0, t.landingMm[0] / 1000);
          to(2, t.landingMm[2] / 1000);
          to(0, t.thresholdMm[0] / 1000 + 2);
          expect(drops).toBe(16);
          to(2, t.thresholdMm[2] / 1000);
        }
        to(0, start.centre[0]);
        expect(pose().support).toBe(start.support);
        expect(pose().centre[1]).toBeCloseTo(start.centre[1], 5);
        const current = pose();
        const interrupted = display.select("patches");
        lifetime.abort();
        expect(await interrupted).toBe(false);
        expect(display.current()).toBe(false);
        expect(display.stats().leases).toBe(0);
        expect(lease.current().covered).toBeUndefined();
        expect(move(0, 0.1).kind).toBe("Incomplete");
        expect(controller.snapshot()).toBe(current);
      } finally {
        controller.dispose();
        lease.dispose();
        lease.dispose();
      }
      expect(engine.getBodies()).toHaveLength(0);
    });
  },
);

it("will not activate a moved or missing cold layer, including the seed-derived ground", async () => {
  const { access } = await stock("6004", "Upper floor", "5");
  const { grant, candidates } = access;
  const stair = access.stairs?.[0];
  if (!stair) throw Error("No verified registered riser");
  await native(async (scene, engine) => {
    for (const owner of [stair.stair, parseDurableId("terraces:survey-ground", "")]) {
      const moved = structuredClone(candidates);
      const layer = moved.find((p) => p.owner === owner);
      if (!layer) throw Error("Missing covered owner");
      const positions = layer.collision.positions;
      for (let i = 1; i < positions.length; i += 3) positions[i] = Number(positions[i]) - 0.03;
      await expect(activateStaticContacts(scene, grant, moved, () => grant)).rejects.toMatchObject({
        path: "/physics/static/digest",
      });
      expect(engine.getBodies()).toHaveLength(0);
      await expect(
        activateStaticContacts(
          scene,
          grant,
          candidates.filter((p) => p.owner !== owner),
          () => grant,
        ),
      ).rejects.toThrow();
      expect(engine.getBodies()).toHaveLength(0);
    }
  });
});

it("separates an optically sealed upper mouth from a missing native support triangle", async () => {
  const { lifetime, access, cold, district, run, rock } = await stock(
    "70032",
    "Upper floor (−4.50 m)",
    "8",
  );
  if (!run.cut) throw Error("No measured cut");
  const sealed = new SubtractiveVolumeBuilder().build({ ...run.cut.field, voids: [] });
  if (sealed.kind !== "Built") throw Error("No sealed comparison");
  const { grant, candidates } = access;
  await native(async (scene, engine) => {
    // Only Babylon sees the uncut rock. The real physics barrier still sees
    // a clear path to the back. A new lease cannot legitimise either error.
    const view = present(scene, cold, district, sealed.mesh.geometry);
    const lease = await activateStaticContacts(scene, grant, candidates, () => grant);
    if (lease.kind !== "Activated") throw Error("Missing real contact");
    try {
      view.optical();
      physical(scene, lease.current, view, rock);
      await expect(view.open(lifetime.signal)).rejects.toThrow("Unsealed terrace display");
      expect(engine.getBodies()).toHaveLength(grant.pins.length);
      physical(scene, lease.current, view, rock);
    } finally {
      lease.dispose();
    }
    expect(engine.getBodies()).toHaveLength(0);
  });
  await native(async (scene, engine) => {
    const view = present(scene, cold, district);
    const detail = await view.open(lifetime.signal);
    if (!detail) throw Error("Missing genuine display");
    expect(await detail.select("patches")).toBe(true);
    view.optical();
    const missing = candidates.map((layer) => {
      if (layer.owner !== rock) return layer;
      const { positions, indices } = layer.collision;
      // Lose exactly one face from the centreline floor just beyond the
      // first roof, not an arbitrary byte, degenerate or malformed mesh.
      for (let i = 0; i < indices.length; i += 3) {
        const vertices = indices.subarray(i, i + 3);
        if (
          vertices.every(
            (v) =>
              positions[v * 3 + 1] === view.floor &&
              Number(positions[v * 3]) >= view.gate + 0.5 &&
              Number(positions[v * 3]) <= view.gate + 1 &&
              Math.abs(Number(positions[v * 3 + 2]) - view.z) <= 0.5,
          )
        ) {
          return {
            ...layer,
            collision: { positions, indices: indices.filter((_, j) => j < i || j >= i + 3) },
          };
        }
      }
      throw Error("Missing independent sample inside the covered run");
    });
    await expect(activateStaticContacts(scene, grant, missing, () => grant)).rejects.toMatchObject({
      path: "/physics/static/digest",
    });
    expect(engine.getBodies()).toHaveLength(0);
    expect(detail.current()).toBe(true);
    view.optical();
    // Retiring the bound target while preparation is in flight cannot
    // reattach the previous material's slot to a different surface.
    const geometry = view.mesh.geometry;
    const retreat = detail.select("cells");
    view.mesh.material = null;
    expect(await retreat).toBe(false);
    expect(detail.current()).toBe(false);
    expect(view.mesh.geometry === geometry).toBe(true);
    lifetime.abort();
    expect(detail.stats().residentBytes).toBe(0);
  });
});
