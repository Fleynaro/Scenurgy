import type { Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { literalElevationCapability } from "@scenurgy/settlement-pack/transport/literal-elevation";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { activateStaticContacts } from "../../../apps/client/physics/static-contacts";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import {
  activateLiteralGradeContacts,
  readLiteralGradeContacts,
} from "../../../apps/client/rendering/site/transport/literal-contacts";
import { native } from "../physics/static-contact-scene";
import { mounted } from "./literal-approach-fixture";
import { id, profiles, signal } from "./literal-world-fixture";

it.each(profiles)(
  "walks the actual gradejoin native route from a recovered $pitch m Site",
  async (profile) => {
    const { a, kit, request, selection, use } = await mounted(profile);
    const registry = new InstalledLayoutRegistry([
      literalElevationCapability(kit, use(a.cold).ports),
    ]);
    expect((await registry.handle(a.cold, request, signal)).kind).toBe("Committed");
    const warm = await readLiteralGradeContacts(
      a.cold,
      kit,
      selection.wedge,
      use(a.cold).ports,
      signal,
    );
    const saved = a.cold.captureRootCheckpoint();
    const replay = WorldJournal.recover(a.old.genesis, structuredClone(saved));
    const cold = replay.fork(id("walking-continuation"));
    const port = use(cold);
    const access = await readLiteralGradeContacts(cold, kit, selection.wedge, port.ports, signal);
    if (!access || !warm) throw Error("Missing genuine gradejoin contact set");
    expect(port.permits()).toBe(0);
    expect(access.grant.pins).toEqual(warm.grant.pins);
    expect(access.witness).toBe(warm.witness);
    expect(access.grant.pins).toHaveLength(9);
    const [landing, ramp, upper] = access.path;
    if (!landing || !ramp || !upper) throw Error("Missing physical route");

    await native(async (scene, engine) => {
      const latest = () => (access.current() ? access.grant : undefined);
      const tampered = structuredClone(access.candidates);
      const bad = tampered.find((candidate) => candidate.owner === ramp);
      if (!bad) throw Error("Missing ramp collider");
      const p = bad.collision.positions;
      for (let k = 1; k < p.length; k += 3) p[k] = Number(p[k]) + 0.125;
      await expect(
        activateStaticContacts(scene, access.grant, tampered, latest, { signal }),
      ).rejects.toMatchObject({ path: "/physics/static/digest" });
      expect(engine.getBodies()).toHaveLength(0);
      await expect(
        activateStaticContacts(
          scene,
          access.grant,
          access.candidates.filter(({ owner }) => owner !== landing),
          latest,
        ),
      ).rejects.toMatchObject({ path: "/physics/static/bodies" });
      expect(engine.getBodies()).toHaveLength(0);
      expect(await activateLiteralGradeContacts(scene, { ...access }, signal)).toBeUndefined();
      expect(engine.getBodies()).toHaveLength(0);
      const lease = await activateLiteralGradeContacts(scene, access, signal);
      if (!lease) throw Error("Native lease did not activate");
      const controller = createGroundedTraversal(scene, lease.current, siteWalker);
      try {
        expect(engine.getBodies()).toHaveLength(9);
        const { axis, sign } = profile;
        const { fromM } = a.demand.transition;
        const lower = a.demand.exit.atMm;
        const top = a.demand.district.stations.find(
          ({ id: station }) => station === a.demand.destination,
        )?.candidates[0]?.atMm;
        if (!top) throw Error("No physical finish");
        const pos = (along: number, y: number): Vec3 =>
          axis === 0 ? [along, y, fromM[2]] : [fromM[0], y, along];
        const at = fromM[axis] - sign * 0.7;
        const start = controller.reset(
          lease.current(),
          pos(at, fromM[1] + siteWalker.height / 2 + 0.21),
        );
        if (start.kind !== "Placed") throw Error(JSON.stringify({ at, start }));
        expect(start.pose.support).toBe(access.source);
        // Measured native heights on either side of both elevated joints, from a
        // headless real engine, not renderer picking or the controller's target.
        const ray = createSolidRayQuery(scene, lease.current, 4, 1e-5);
        const above = (x: number, height: number) =>
          ray({ ...lease.current(), from: pos(x, height + 0.25), to: pos(x, height - 0.25) });
        const runStart = lower[axis] / 1000;
        const runEnd = runStart + (sign * a.run.length) / 1000;
        expect(above(runStart - sign * 0.25, lower[1] / 1000)).toMatchObject({
          kind: "Hit",
          owner: landing,
        });
        expect(above(runStart + sign * 0.25, lower[1] / 1000)).toMatchObject({
          kind: "Hit",
          owner: ramp,
        });
        expect(above(runEnd - sign * 0.25, top[1] / 1000)).toMatchObject({
          kind: "Hit",
          owner: ramp,
        });
        expect(above(runEnd + sign * 0.25, top[1] / 1000)).toMatchObject({
          kind: "Hit",
          owner: upper,
        });
        const finish = top[axis] / 1000 - sign * 1;
        const seen = new Set([start.pose.support]);
        let pose = start.pose;
        for (let n = 0; n < 400; n++) {
          const distance = finish - pose.centre[axis];
          if (Math.abs(distance) < 5e-5) break;
          const drive = Math.max(-1, Math.min(1, distance / siteWalker.stepMetres));
          lease.advance();
          const step = controller.step(lease.current(), axis === 0 ? [drive, 0] : [0, drive]);
          if (step.kind !== "Moved")
            throw Error(JSON.stringify({ step, pose, finish, lower, top }));
          pose = step.pose;
          seen.add(pose.support);
        }
        expect([...seen]).toEqual([access.source, access.wedge, landing, ramp, upper]);
        expect(pose.centre[axis]).toBeCloseTo(finish, 4);
        expect(pose.centre[1]).toBeCloseTo(
          top[1] / 1000 + siteWalker.height / 2 + siteWalker.skinMetres,
          3,
        );
        expect(pose.support).toBe(upper);
        cold.acquireWriter();
        expect(access.current()).toBe(false);
        expect(lease.current().covered).toBeUndefined();
        expect(controller.step(lease.current(), [0.25, 0]).kind).toBe("Incomplete");
        expect(controller.snapshot()).toBe(pose);
      } finally {
        controller.dispose();
        lease.dispose();
      }
      expect(engine.getBodies()).toHaveLength(0);
    });
    expect(replay.captureRootCheckpoint()).toEqual(saved);
  },
);
