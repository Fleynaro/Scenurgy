import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { parseDurableId } from "@scenurgy/contracts";
import { restMotionTicks, type RestPose } from "@scenurgy/generation/rest";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it, vi } from "vitest";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { registration } from "../../../apps/client/player/capabilities/seating.player";
import { receiveSeat } from "../../../apps/client/player/capabilities/seating/session";
import { seatingMotion } from "../../../apps/client/player/capabilities/seating/motion";
import { mountOccupants, supportSheet } from "../../../apps/client/rendering/occupants";
import { mountMechanismDraws } from "../../../apps/client/rendering/mechanism-draws";

const suffix = "8c013bf0-549c-42e3-95b3-07e6d273f176";
const { capability } = registration;
const draft = (style: string, wood: string) =>
  capability.author(
    "809",
    suffix,
    new Map([
      ["style", style],
      ["wood", wood],
    ]),
  );

/** @param scene - Actual retained Babylon matrices. @param poses - World samples.
 * Check both cap centres and the zero-length head, independently of the
 * renderer’s axis alignment. A stretched, swapped or frozen member fails. */
function error(scene: Scene, poses: readonly RestPose[]) {
  let worst = 0;
  for (const pose of poses)
    for (const c of pose.capsules) {
      const member = scene.getMeshByName(pose.id + "/" + c.id);
      if (!member) throw Error("No actor geometry");
      const a = new Vector3(...c.from),
        b = new Vector3(...c.to);
      const half = Vector3.Distance(a, b) / 2;
      const matrix = member.computeWorldMatrix(true);
      const transformed = (y: number) => Vector3.TransformCoordinates(new Vector3(0, y, 0), matrix);
      worst = Math.max(
        worst,
        Vector3.Distance(transformed(-half), a),
        Vector3.Distance(transformed(half), b),
      );
    }
  return worst;
}

it.each([
  ["upholstered", "oak"],
  ["ladder", "walnut"],
] as const)(
  "preserves verified %s contact through a cold mid-motion save, stand and actor transfer",
  async (style, wood) => {
    const telemetry = new Telemetry("test", false);
    const observe = (phase: string) => telemetry.observe(phase);
    const engine = new NullEngine();
    const signal = new AbortController().signal;
    try {
      expect(playerCapabilities).toContain(capability);
      const request = await draft(style, wood);
      const genesis = await capability.genesis(request);
      expect((await resolvePlayerCatalog(genesis.catalog, request)).capability).toBe(capability);
      const source = { kind: "fresh", request } as const;
      const { journal, runtime, model, floor } = await receiveSeat(source, signal, observe);
      const [a, b] = runtime.actors;
      expect(Object.isFrozen(runtime.travelBounds.min)).toBe(true);
      expect(runtime.travelBounds.max[2]).toBeLessThan(floor.max[1]);
      if (!a || !b) throw Error("Expected two participants");
      expect(runtime.port.address.occurrencePath).toEqual(
        style === "upholstered" ? ["seat", "seatPad"] : ["seat"],
      );
      expect(model.meshes.some((m) => m.material === "interior:" + wood + "Oil")).toBe(true);
      expect(model.meshes.some((m) => m.material === "interior:saddleLeather")).toBe(
        style === "upholstered",
      );
      const motion = seatingMotion(journal, runtime, source, () => true, signal);
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      mountMechanismDraws(scene, model);
      supportSheet(scene, floor);
      const initial = motion.read().actors;
      const project = mountOccupants(scene, initial);
      const geometries = scene.meshes.map((m) => {
        if (!(m instanceof Mesh) || !m.geometry) throw Error("Missing retained buffer");
        return m.geometry;
      });
      const walk = motion.act(a);
      expect(motion.read().phase).toBe("vacant");
      expect(await motion.act(b)).toBe(false);
      expect(await walk).toBe(true);
      expect(motion.read().phase).toBe("approaching");
      let worst = error(scene, initial),
        outside = 0;
      function check(poses: readonly RestPose[]) {
        project(poses);
        // A cold recovery in mid-motion must frame egress, not just the
        // bodies presently visible. Include the curved tips of every limb.
        for (const actor of poses)
          for (const c of actor.capsules)
            for (const p of [c.from, c.to])
              for (const d of [0, 1, 2] as const)
                outside = Math.max(
                  outside,
                  runtime.travelBounds.min[d] - p[d] + c.radius,
                  p[d] + c.radius - runtime.travelBounds.max[d],
                );
        worst = Math.max(worst, error(scene, poses));
      }
      for (let i = 0; i < 63; i++) check(motion.advance().actors);
      expect(motion.read().actors[1]).toEqual(initial[1]);
      expect(motion.read().actors[0]).not.toEqual(initial[0]);
      const saved = motion.snapshot();
      expect(saved).toMatchObject({ revision: 2, tick: 63 });
      const cold = WorldJournal.recover(
        genesis,
        structuredClone(journal.captureRootCheckpoint()),
      ).fork(parseDurableId("player:active", ""));
      const thaw = { kind: "restored", journal: cold, simulation: saved } as const;
      const recovered = await receiveSeat(thaw, signal, observe);
      expect(recovered.runtime.port.recipe).toBe(runtime.port.recipe);
      expect(recovered.runtime.travelBounds).toEqual(runtime.travelBounds);
      const muted = seatingMotion(cold, recovered.runtime, thaw, () => true, signal);
      expect(muted.read()).toEqual(motion.read());
      for (let i = 0; i < restMotionTicks; i++) muted.advance();
      expect(muted.read().phase).toBe("approaching");
      expect(await muted.act(b)).toBe(false);
      expect(cold.head().revision).toBe(2);
      for (const stale of [
        { revision: 3 },
        { witness: "0".repeat(64) },
        { tick: restMotionTicks + 1 },
      ]) {
        const dropped = seatingMotion(
          cold,
          recovered.runtime,
          { ...thaw, simulation: { ...saved, ...stale } },
          () => true,
          signal,
        );
        expect(dropped.tick()).toBe(0);
      }
      let live = true;
      const resumed = seatingMotion(
        cold,
        recovered.runtime,
        { ...thaw, checkpointWritable: true },
        () => live,
        signal,
      );
      expect(resumed.read()).toEqual(motion.read());
      for (let i = 63; i < restMotionTicks; i++) check(resumed.advance().actors);
      await vi.waitFor(() => {
        expect(resumed.pending()).toBe(false);
      });
      expect(resumed.read().phase).toBe("seated");
      expect(cold.head().revision).toBe(3);
      expect(await resumed.act(b)).toBe(false);
      const pel = resumed.read().actors[0]?.capsules.find((c) => c.id === "pelvis");
      if (!pel) throw Error("Missing physical contact");
      expect(pel.from[1] - pel.radius).toBeCloseTo(runtime.port.placed.position[1], 8);
      expect(await resumed.act(a)).toBe(true);
      expect(resumed.read().phase).toBe("departing");
      for (let i = 0; i < restMotionTicks; i++) {
        expect(resumed.canAct(b)).toBe(false);
        check(resumed.advance().actors);
      }
      await vi.waitFor(() => {
        expect(resumed.pending()).toBe(false);
      });
      expect(resumed.read().actors).toEqual(initial);
      expect(resumed.read().phase).toBe("vacant");
      expect(cold.head().revision).toBe(5);
      expect(await resumed.act(b)).toBe(true);
      for (let i = 0; i < restMotionTicks; i++) check(resumed.advance().actors);
      await vi.waitFor(() => {
        expect(resumed.pending()).toBe(false);
      });
      expect(resumed.read().actor).toBe(b);
      expect(resumed.read().phase).toBe("seated");
      expect(resumed.read().actors[0]).toEqual(initial[0]);
      expect(worst).toBeLessThan(2e-6);
      expect(outside).toBeLessThan(1e-7);
      expect(scene.meshes.length).toBe(geometries.length);
      scene.meshes.forEach((m, i) => {
        expect(m instanceof Mesh && m.geometry).toBe(geometries[i]);
      });
      live = false;
      expect(await resumed.act(b)).toBe(false);
      expect(cold.head().revision).toBe(7);
      expect(journal.head().revision).toBe(2);
    } finally {
      engine.dispose();
      await telemetry.shutdown();
    }
  },
  30000,
);

it("refuses stale commands, unsupported choices, and the host-only command namespace", async () => {
  await expect(draft("unsupported", "oak")).rejects.toThrow();
  await expect(draft("ladder", "oak-oil")).rejects.toThrow();
  const request = await draft("upholstered", "walnut");
  await expect(
    capability.review(request, request.command.replace("player:generate-", "resthost:")),
  ).rejects.toThrow();
  await expect(
    capability.review(request, request.command.replace("upholstered", "unsupported")),
  ).rejects.toThrow();
  const controller = new AbortController();
  controller.abort();
  await expect(
    receiveSeat({ kind: "fresh", request }, controller.signal, () => {
      throw Error("Should not dispatch");
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
});
