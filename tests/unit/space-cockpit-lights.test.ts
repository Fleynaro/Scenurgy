import { describe, expect, it } from "vitest";
import { lampLevel, standby } from "../../apps/client/games/space/instruments/panel-lights";
import {
  panelOwner,
  roundReceiver,
} from "../../apps/client/games/space/instruments/panel-geometry";
import { restingControls } from "../../apps/client/games/space/instruments/telemetry";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
const normal = { controls: restingControls, boosting: false, contacts: [], hull: 1 };
const v = {
  slot: 1,
  id: "slot-1",
  modelId: "tie-fighter",
  range: 177,
  local: { x: 1, y: 0, z: -177 },
  relation: "hostile",
  pursuing: true,
  attacking: false,
} as const;
describe("inset flight circuits and authored receiver style", () => {
  it("only deliberate mounted lens and glass labels bind, including private shared material spans", () => {
    expect(panelOwner("switch.live.lamp.contact.lens1")).toBe("lamp.contact");
    expect(panelOwner("live.lamp.power")).toBe("lamp.power");
    expect(panelOwner("live.lamp.contacted")).toBeUndefined();
    expect(roundReceiver({ part: "live.screen.target" } as GalleryMesh)).toBe(false);
    expect(
      roundReceiver({
        part: "batch",
        surfaces: [{ sourcePart: "pod.live.screen.target.round" }],
      } as unknown as GalleryMesh),
    ).toBe(true);
    expect(roundReceiver({ part: "live.screen.target.rounding" } as GalleryMesh)).toBe(false);
  });
  it("keeps all inactive circuits at stable low standby; live contacts, supply and commanded boost have distinct stable levels", () => {
    expect(lampLevel("power", normal, 0)).toBeGreaterThan(standby);
    for (const k of ["threat", "contact", "brake", "fire", "boost", "damage"] as const) {
      expect(lampLevel(k, normal, 0)).toBe(standby);
      expect(lampLevel(k, normal, 13.4)).toBe(standby);
    }
    expect(lampLevel("contact", { ...normal, contacts: [v] }, 22)).toBeGreaterThan(standby);
    expect(lampLevel("boost", { ...normal, boosting: true }, 22)).toBeGreaterThan(1);
    expect(
      lampLevel("brake", { ...normal, controls: { ...restingControls, brake: true } }, 22),
    ).toBeGreaterThan(1);
    expect(
      lampLevel("fire", { ...normal, controls: { ...restingControls, fire: true } }, 22),
    ).toBeGreaterThan(1);
  });
  it("pulses actual pursuit and impact; holds a dim damage memory after impact, without dependence on frame rate", () => {
    const pursuit = { ...normal, threat: v };
    expect(lampLevel("threat", pursuit, 0) - lampLevel("threat", pursuit, 0.47)).toBeGreaterThan(1);
    expect(lampLevel("threat", pursuit, 0)).toBeCloseTo(lampLevel("threat", pursuit, 0.94));
    const hit = { ...normal, hull: 0.74, damage: { local: v.local, time: 0 } };
    expect(lampLevel("damage", hit, 0) - lampLevel("damage", hit, 0.575)).toBeGreaterThan(1);
    expect(lampLevel("damage", hit, 3)).toBe(lampLevel("damage", hit, 3.575));
    expect(lampLevel("damage", { ...hit, hull: 0.22 }, 3)).not.toBe(
      lampLevel("damage", { ...hit, hull: 0.22 }, 3.575),
    );
  });
});
