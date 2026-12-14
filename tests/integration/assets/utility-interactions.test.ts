import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import cards from "@scenurgy/utilities-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { retainedMember } from "./retained-pose-survey";

/** @param id - Builder ID. @param edits - Author edits including LOD.
 * @returns A checked Models worker partition, including optional omissions. */
async function build(id: string, edits: GalleryValues) {
  const card = cards.find((c) => c.id === id);
  if (!card) throw Error("Missing utilities fixture");
  return bindMechanisms(await card.build({ ...card.presets[0]?.values, ...edits }));
}
/** @param m - Real submitted buffers. @param id - Exact measured part.
 * @param j - Coordinate. @param poses - Optional live projection. */
function axis(m: GalleryModel, id: string, j: 0 | 1 | 2, poses: readonly MechanismPose[] = []) {
  const values = retainedMember(m, id, poses).map((p) => p[j]);
  const lo = Math.min(...values),
    hi = Math.max(...values);
  return { lo, hi, mid: (lo + hi) / 2, span: hi - lo };
}
/** @param m - Current partition. @param index - One child among siblings. */
function drive(m: GalleryModel, index = 0) {
  const plan = m.mechanisms,
    control = plan?.controls[index];
  if (!plan || !control) throw Error("Unbound utility control");
  const state = createMechanismState(plan);
  state.setTarget(control, 1, 0);
  return {
    control,
    at: (fraction = 1) => state.poses(Math.round(control.durationTicks * fraction)),
  };
}
for (const lod of ["near", "mid", "far"]) {
  it(
    "unseats covers vertically, slides above the rim and sets the exact underside on grade at " +
      lod,
    async () => {
      for (const [id, member, fixed, options] of [
        [
          "access-cover",
          "lid.disk.plate",
          "seat.rim.main",
          { diameter: 1.03, thickness: 0.118, relief: 0.29 },
        ],
        [
          "drain-grate",
          "ties.bar.0",
          "casting.frame.outer",
          { lugs: false, height: 0.135, cross: 3, missing: 2, recess: 0.19 },
        ],
        [
          "drain-grate",
          "rack.bar.0",
          "casting.frame.outer",
          { lugs: false, height: 0.12, cross: 0, transverse: true, recess: 0.21 },
        ],
      ] as const) {
        const model = await build(id, { lod, ...options });
        const { at } = drive(model);
        const midway = at(0.5),
          end = at();
        expect(axis(model, member, 1, midway).lo).toBeGreaterThan(axis(model, fixed, 1).hi);
        expect(axis(model, member, 0, end).lo).toBeGreaterThan(axis(model, fixed, 0).hi);
        expect(axis(model, member, 1, end).lo).toBeCloseTo(0, 6);
        expect(retainedMember(model, fixed, end)).toEqual(retainedMember(model, fixed));
      }
    },
  );
  it("keeps the grate on its pin, including a broken pattern at " + lod, async () => {
    const model = await build("drain-grate", {
      lod,
      lugs: true,
      bars: 7,
      missing: 2,
      transverse: true,
      depth: 0.74,
    });
    const { control, at } = drive(model);
    expect(control.outputs.some((o) => o.part === "rack.bar.1" || o.part.startsWith("lugs."))).toBe(
      false,
    );
    const end = at();
    expect(axis(model, "casting.frame.outer", 1, end).hi).toBeGreaterThan(0.71);
    expect(axis(model, "rack.bar.3", 1, end).mid).toBeGreaterThan(0.35);
    if (lod !== "far")
      expect(retainedMember(model, "lugs.pin.1", end)).toEqual(retainedMember(model, "lugs.pin.1"));
  });
  it(
    "moves vents with their own bay without taking the reveal or neighbouring cover at " + lod,
    async () => {
      const model = await build("service-cabinet", {
        lod,
        bays: 4,
        width: 2.12,
        depth: 0.67,
        slots: 7,
        hinge: 4,
      });
      const { control, at } = drive(model, 1);
      const end = at();
      expect(model.mechanisms?.controls).toHaveLength(4);
      expect(control.outputs.some((o) => /hinge|seal/u.test(o.part))).toBe(false);
      for (const part of ["bay.1.door.panel", "bay.1.vent.1.panel.back"])
        expect(axis(model, part, 2, end).hi - axis(model, part, 2).hi).toBeGreaterThan(0.32);
      for (const part of ["body.case.shell", "bay.0.door.panel", "bay.3.vent.1.panel.back"])
        expect(retainedMember(model, part, end)).toEqual(retainedMember(model, part));
      if (lod !== "far") {
        expect(
          axis(model, "bay.1.handle.grip", 2, end).mid - axis(model, "bay.1.handle.grip", 2).mid,
        ).toBeGreaterThan(0.3);
        expect(
          axis(model, "bay.1.vent.1.louver.1", 2, end).hi -
            axis(model, "bay.1.vent.1.louver.1", 2).hi,
        ).toBeGreaterThan(0.31);
      }
    },
  );
  it(
    "spins just one real rotor without orbiting its hub or turning the guard at " + lod,
    async () => {
      const model = await build("condenser", {
        lod,
        rows: 3,
        columns: 3,
        blades: 7,
        diameter: 0.55,
        rings: 1,
      });
      const { control, at } = drive(model, 7);
      expect(model.mechanisms?.controls).toHaveLength(9);
      expect(control.outputs).toHaveLength(8);
      const end = at(),
        hub = "fan.2.1.hub.motor",
        blade = "fan.2.1.blade.0";
      const radius = axis(model, blade, 0).mid - axis(model, hub, 0).mid;
      expect(axis(model, blade, 1, end).mid - axis(model, hub, 1).mid).toBeCloseTo(
        radius * Math.sin(Math.PI / 7),
        5,
      );
      expect(axis(model, blade, 2, end).mid).toBeCloseTo(axis(model, blade, 2).mid, 6);
      for (const part of ["fan.2.1.rim.bezel", "fan.1.1.blade.0"])
        expect(retainedMember(model, part, end)).toEqual(retainedMember(model, part));
    },
  );
  it("operates only visible crossheads and seated cap hardware at " + lod, async () => {
    const tap = await build("water-stand", { lod, dual: true, reach: 0.31, tapSize: 0.023 });
    const caps = await build("hydrant", { lod, branches: 4, spread: 231, chain: true });
    if (lod === "far") {
      expect(tap.mechanisms).toBeUndefined();
      expect(caps.mechanisms).toBeUndefined();
      return;
    }
    expect(tap.mechanisms?.controls).toHaveLength(2);
    const front = drive(
      tap,
      tap.mechanisms?.controls.findIndex((c) => c.path?.[0] === "front"),
    ).at();
    expect(axis(tap, "front.handle.cross", 2, front).span).toBeCloseTo(
      axis(tap, "front.handle.cross", 0).span,
      6,
    );
    expect(retainedMember(tap, "rear.handle.cross", front)).toEqual(
      retainedMember(tap, "rear.handle.cross"),
    );
    expect(retainedMember(tap, "front.spout.drop", front)).toEqual(
      retainedMember(tap, "front.spout.drop"),
    );
    expect(caps.mechanisms?.controls).toHaveLength(4);
    const { at, control } = drive(caps, 2);
    expect(control.outputs.map((o) => o.part)).toEqual(["outlet.2.cap.cover", "outlet.2.nut.end"]);
    const end = at();
    const nut = "outlet.2.nut.end";
    expect(Math.abs(axis(caps, nut, 1, end).span - axis(caps, nut, 1).span)).toBeGreaterThan(0.001);
    for (const j of [0, 1, 2] as const)
      expect(axis(caps, nut, j, end).mid).toBeCloseTo(axis(caps, nut, j).mid, 6);
    expect(retainedMember(caps, "outlet.0.cap.cover", end)).toEqual(
      retainedMember(caps, "outlet.0.cap.cover"),
    );
    if (lod === "near")
      expect(retainedMember(caps, "keeper.loop.0", end)).toEqual(
        retainedMember(caps, "keeper.loop.0"),
      );
  });
}
