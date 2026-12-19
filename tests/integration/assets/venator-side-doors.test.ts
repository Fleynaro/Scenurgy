import { expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { buildVenatorInspection } from "@scenurgy/star-wars-pack/levels/venator/installation";
import { blocked } from "./triangle-contact-fixture";

it.each([
  ["near", 1000, 100],
  ["mid", 1137, 104],
  ["far", 850, 90],
] as const)(
  "slides four rigid side plates into their cheeks without changing the membrane, room or main shutter at %s",
  async (lod, length, beam) => {
    const ship = await buildVenatorInspection({ lod, length, beam, bayOpening: 37 });
    const owners = new Set(ship.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? [m.part]));
    validateMechanismManifest(ship.mechanisms, owners);
    const drive = createMechanismState(ship.mechanisms),
      side = { id: "starboardHangarDoors" },
      top = { id: "mainHangarDoors" };
    const pane = ship.meshes.find((m) => m.surfaces?.some((r) => r.part === "aftbay.gate.field"));
    expect(pane?.nonSolid).toBe(true);
    const leaves = ship.meshes.filter((m) => m.part.startsWith("sideGate"));
    expect(leaves).toHaveLength(4);
    expect(leaves.every((m) => !m.nonSolid && (m.opacity ?? 1) === 1)).toBe(true);
    const k = length / 1000,
      b = (k * beam) / 100,
      y = 10.93312101910828;
    const project = (at: number) => {
      const poses = new Map(drive.poses(at).map((v) => [v.part, v]));
      return leaves.map((m) => {
        const pose = poses.get(m.part);
        if (!pose) throw Error("Missing articulated panel");
        expect(pose.linear).toBeUndefined();
        expect(pose.rotation).toEqual([0, 0, 0, 1]);
        expect(pose.translation.slice(0, 2)).toEqual([0, 0]);
        return {
          indices: m.indices,
          positions: m.positions.map((v, i) => v + (i % 3 === 2 ? pose.translation[2] : 0)),
        };
      });
    };
    const sampled = (at: number) => {
      const stock = project(at);
      return (u: number, v: number) =>
        blocked(stock, [115 * b, (y + v) * k, (-119 + u) * k], [1, 0, 0], 4 * b);
    };
    expect(drive.read(side, 0)).toMatchObject({ current: 1, moving: false });
    // Test the actual triangles, not just the UI or recorded target value.
    const start = project(0);
    const empty = sampled(0);
    for (const u of [-21, 0.12, 21]) for (const v of [-5, 0.11, 5]) expect(empty(u, v)).toBe(false);
    drive.setTarget(side, 0, 0);
    expect(drive.read(side, 60).current).toBeGreaterThan(0);
    expect(drive.read(side, 60).current).toBeLessThan(1);
    const closed = sampled(150);
    for (const u of [-21, -13, -4, 0.12, 3, 14, 21])
      for (const v of [-6, -2, 0.1, 3, 6]) expect(closed(u, v)).toBe(true);
    drive.setTarget(side, 0.25, 150);
    const part = sampled(300);
    expect(part(0.1, 0.1)).toBe(false);
    expect(part(6, 0.2)).toBe(false);
    expect(part(0.2, 6)).toBe(false);
    for (const a of [-1, 1]) for (const b of [-1, 1]) expect(part(a * 6, b * 5)).toBe(true);
    expect(part(12, 0)).toBe(true);
    drive.setTarget(side, 1, 300);
    expect(drive.read(top, 450)).toMatchObject({ current: 0.37, moving: false });
    expect(sampled(450)(-0.9, 2)).toBe(false);
    expect(project(450)).toEqual(start);
  },
  30000,
);
