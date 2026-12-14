import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { buildVenatorLift, poseLiftContacts } from "@scenurgy/star-wars-pack/levels/venator/lift";
import gallery from "@scenurgy/star-wars-pack/gallery";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

it.each([0, 1, 2] as const)(
  "moves both thresholds and actual collision faces without a rebuild at LOD %i",
  async (lod) => {
    // Stress the narrowest pocket with the widest portal and a nonintegral
    // shaft height. Compare the other physical stop, not a guessed translation.
    const edits = { rise: 13.25, portalWidth: 3.2, width: 5.6 };
    const lower = await buildVenatorLift(lod, edits);
    const upper = await buildVenatorLift(lod, { ...edits, parkedAt: "upper" });
    for (const [from, to] of [
      [lower, upper],
      [upper, lower],
    ] as const) {
      const control = from.mechanisms.controls[0];
      if (!control) throw Error("Missing lift manifest");
      const live = createMechanismState(structuredClone(from.mechanisms));
      const duration = control.durationTicks;
      const buffer = from.contact.slice();
      live.setTarget({ path: ["lift"], id: "floor" }, 1 - control.initial, 0);
      expect(() => {
        live.setTarget(control, 0.5, 0);
      }).toThrow();
      const pose = (tick: number, owner: string) =>
        live.poses(tick).find((p) => p.part === owner)?.translation;
      expect(pose(47, "lift.car.floor")).toEqual([0, 0, 0]);
      const mid = Math.floor(duration / 2);
      const half = pose(mid, "lift.car.floor");
      expect(Math.abs(half?.[1] ?? 0)).toBeCloseTo(6.625, 1);
      const sealed = poseLiftContacts(from, live.poses(mid), buffer);
      expect(sealed).toBe(buffer);
      for (const owner of [
        "lower.left.leaf",
        "upper.left.leaf",
        "car.fore.l.gate",
        "car.aft.l.gate",
      ]) {
        const lead = from.movingContacts.find(({ part }) => part === "lift." + owner + ".track0");
        if (!lead) throw Error("Missing closing blade");
        const xs = sealed.slice(lead.start, lead.end).filter((_, i) => i % 3 === 0);
        expect(Math.max(...xs)).toBeCloseTo(0, 5);
      }
      live.stop(control, mid);
      const resumed = createMechanismState(from.mechanisms, live.snapshot());
      expect(resumed.poses(mid + 2)).toEqual(live.poses(mid));
      resumed.setTarget(control, 1 - control.initial, mid + 3);
      const arrived = poseLiftContacts(from, resumed.poses(duration + mid + 3), buffer);
      expect(arrived.length).toBe(to.contact.length);
      let error = 0;
      for (let i = 0; i < arrived.length; i++)
        error = Math.max(error, Math.abs(Number(arrived[i]) - Number(to.contact[i])));
      expect(error).toBeLessThan(0.00001);
      expect(() => poseLiftContacts(from, live.poses(mid), from.contact)).toThrow();
    }
  },
);

it.each(["venator-turbolift", "venator-layout"])(
  "retains scoped lift output owners on %s in the worker partition",
  async (id) => {
    const card = gallery.find((c) => c.id === id);
    if (!card) throw Error("Missing installed deck");
    const source = await card.build({ ...card.presets[0]?.values, lod: 2, destructible: true });
    const model = bindMechanisms(source);
    const trip = model.mechanisms?.controls.find((c) => c.id === "floor");
    expect(trip?.path).toEqual(id === "venator-layout" ? ["shaft", "lift"] : ["lift"]);
    expect(trip?.outputs.some((o) => o.part.endsWith("lift.car.floor"))).toBe(true);
    expect(model.fracture).toBeDefined();
  },
  30000,
);
