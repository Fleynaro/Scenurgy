import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildObservationRoute,
  observationRouteGallery,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/observation-route";
import { blocked } from "./triangle-contact-fixture";

type Route = Awaited<ReturnType<typeof buildObservationRoute>>;

/** Swing the ruler with the actual socket bearing instead of requiring every
 * fixture to be axis aligned. Sample on both sides of each seam. */
function atSocket(at: Vec3, f: Vec3, ahead: number, across: number, height: number): Vec3 {
  return [
    at[0] + f[0] * ahead - f[2] * across,
    at[1] + height,
    at[2] + f[2] * ahead + f[0] * across,
  ];
}

function inspectSeams(route: Route) {
  expect(route.joins.map(({ name }) => name)).toEqual(["quarters", "transfer", "turbolifts"]);
  const contact = [{ positions: route.contact }];
  for (const {
    name,
    socket: { at, yaw },
    roomPort,
    corridorPort,
  } of route.joins) {
    expect(roomPort.contract).toBe("levels:Passage");
    expect(corridorPort.contract).toBe("levels:Passage");
    const facing: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
    for (const side of [-0.42, 0, 0.42]) {
      for (const head of [0.44, 1.55]) {
        const probe = atSocket(at, facing, 0, side, head);
        expect(blocked(contact, probe, facing, 0.16), name + " obstructs walking").toBe(false);
        expect(blocked(route.complete, probe, facing, 0.16), name + " obstructs sight").toBe(false);
      }
      for (const fore of [-0.09, 0.09]) {
        const foot = atSocket(at, facing, fore, side, 0);
        expect(blocked(contact, foot, [0, 1, 0], 0.075), name + " missing floor support").toBe(
          true,
        );
      }
    }
  }
}

describe("Invisible Hand observation route", () => {
  it("admits each installed gallery example before executing its preview", async () => {
    for (const preset of observationRouteGallery.presets) {
      const values = checkedGalleryValues(observationRouteGallery, preset.values);
      const result = await observationRouteGallery.build(values);
      expect(result.facts?.["Verified Levels seams"]).toBe(3);
      expect(result.facts?.["Turbolift landings"]).toBe(preset.values.landings);
    }
  });

  it("joins the reference room and stacked lift lobby at actual open Levels mouths", async () => {
    const model = await buildObservationRoute(0, { cutaway: true });
    inspectSeams(model);
    expect(model.facts["Connected landing"]).toBe(2);
    expect(model.construction.bounds.min[1]).toBeLessThan(-6);
    expect(model.meshes.length).toBeGreaterThan(0);
    expect(
      model.meshes.some((m) =>
        m.surfaces?.some((surface) => surface.part.startsWith("lifts.landing.2.")),
      ),
    ).toBe(true);
    expect(model.meshes.reduce((n, m) => n + m.indices.length, 0)).toBeLessThan(
      model.complete.reduce((n, m) => n + m.indices.length, 0),
    );
    const low = await buildObservationRoute(2);
    inspectSeams(low);
    expect(low.joins.map(({ socket }) => socket)).toEqual(model.joins.map(({ socket }) => socket));
    const digest = (r: Route) =>
      createHash("sha256")
        .update(new Uint8Array(r.contact.buffer, r.contact.byteOffset, r.contact.byteLength))
        .digest("hex");
    expect(digest(low)).toBe(digest(model));
    expect(low.triangles).toBeLessThan(model.triangles);
  });

  it("fits a rotated taper after moving the room opening without changing lift recipes", async () => {
    const model = await buildObservationRoute(1, {
      room: { portalX: 1.1 },
      transfer: { length: 16, turn: 34, endProfile: "square", endWidth: 4.4 },
      connectedLanding: 1,
    });
    inspectSeams(model);
    const [room, , lifts] = model.joins;
    expect(room?.socket.at[0]).toBeCloseTo(1.1, 6);
    expect(lifts?.socket.profile).toBe("square");
    expect(lifts?.socket.width).toBeCloseTo(4.4);
    expect(lifts?.socket.yaw).not.toBeCloseTo(Math.PI / 2, 2);
  });
});
