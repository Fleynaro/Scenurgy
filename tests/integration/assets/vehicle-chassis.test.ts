import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { layout } from "@scenurgy/vehicles-pack/automobiles/layout";
import { defaults, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { compileVehicleDrive, vehicleChassis } from "@scenurgy/vehicles-pack/motion";

const card = gallery.find((item) => item.id === "modern-car");
if (!card) throw Error("Missing automobile card");

it.each(["sedan", "van", "coupe"])(
  "exports as-built wheel and occupant ports on %s",
  async (body) => {
    const values = card.presets.find((p) => p.values.body === body)?.values;
    if (!values) throw Error("Missing fixture");
    const model = structuredClone(await card.build({ ...values, lod: "mid" }));
    const d = layout(
      parameters(Object.fromEntries(Object.keys(defaults).map((key) => [key, values[key]]))),
    );
    const rig = vehicleChassis(model);
    if (!rig || !model.mechanisms) throw Error("Missing drive ports");
    const channels = compileVehicleDrive(model.mechanisms);
    const sampled = compileDirectMechanismRig(model.mechanisms, model.motionParents).sample(
      channels.sample({ distanceMetres: 0, steering: 1 }),
    );
    expect(rig.wheels).toHaveLength(4);
    for (const wheel of rig.wheels) {
      expect(wheel.stroke).toBe(channels.stations.get(wheel.station));
      expect(Math.abs(wheel.x)).toBe(d.track);
      expect(wheel.radius).toBe(d.r);
      expect([d.front, d.rear]).toContain(wheel.z);
    }
    expect(rig.seats).toHaveLength(body === "coupe" ? 2 : 4);
    const driver = rig.seats.find((s) => s.steering);
    if (!driver?.steering) throw Error("No driver");
    const { part, hub, up, radius, lock } = driver.steering;
    const turn = sampled.find((p) => p.part === part);
    if (!turn) throw Error("No wheel");
    const newGrip = applyPose([hub[0] + radius, hub[1], hub[2]], {
      position: turn.translation,
      rotation: turn.rotation,
    });
    expect(newGrip[0]).toBeCloseTo(hub[0] + radius * Math.cos(lock), 6);
    expect(newGrip[1]).toBeCloseTo(hub[1] + radius * Math.sin(lock) * up[1], 6);
    expect(newGrip[2]).toBeCloseTo(hub[2] + radius * Math.sin(lock) * up[2], 6);
    expect(hub[2] - driver.support[2]).toBeCloseTo(0.327, 4);
    for (const seat of rig.seats) {
      expect(
        model.meshes.some(
          (m) => m.part === seat.part || m.surfaces?.some((s) => s.part === seat.part),
        ),
      ).toBe(true);
      expect(seat.support[1]).toBeGreaterThan(seat.floor);
      expect(seat.ceiling).toBeGreaterThan(seat.support[1]);
    }
  },
);

it("never promises dismounted seats or an invisible distant steering rim", async () => {
  for (const [lod, cabinDetails] of [
    ["near", false],
    ["far", true],
  ] as const) {
    const model = await card.build({ ...card.presets[0]?.values, lod, cabinDetails });
    expect(vehicleChassis(model)?.seats).toEqual([]);
  }
});
