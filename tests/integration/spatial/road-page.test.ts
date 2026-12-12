import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it, vi } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import {
  prepareRoadPage,
  roadPageCurrent,
} from "../../../apps/client/rendering/site/transport/runtime";
import { restoreRoadGroup } from "../../../apps/client/rendering/site/transport/source";
import { native } from "../physics/static-contact-scene";
import { read, type Sample } from "./frontier-road-source";
import { installedRoad } from "./layered-road-install";
import { chamber } from "./road-page-chamber";

// Chosen before preparing the first page. Neither signed orientation is
// exercised by the publishing examples, and the second selects an offset shoe.
const cases = [
  { seed: 39051227, yaw: 0, alternate: false },
  { seed: 12346711, yaw: 3, alternate: true },
] as const;
const allowance = 2 * (648 + 168) + 3 * (4968 + 1128);
const signal = new AbortController().signal;

/** @param sample - A held-out station layout, with a registered dry street.
 * @returns A fresh installation and actual restored journal with its previously
 * selected group; no boot/survey geometry from the writer supplies the rig. */
async function recovered(sample: Sample & { alternate: boolean }) {
  const { cold, ports, scope } = await installedRoad(sample, sample.alternate);
  const journal = cold();
  const owner = new AbortController();
  const group = await restoreRoadGroup(journal, ports, scope, owner.signal);
  if (group.kind !== "Ready") throw Error(canonicalJson(group));
  return { journal, kit: ports.site, group, owner, cold };
}

it.each(cases)(
  "stages two real levels with one transform per owner at yaw $yaw",
  async (profile) => {
    const { journal, kit, group } = await recovered(profile);
    const survey = await read(journal, profile, 0.125, kit);
    const retained = journal.head();
    const before = journal.read();
    await native(async (scene, physics) => {
      const { source } = group;
      expect(source.origin).not.toEqual([0, 0]);
      // Keep the unrelated actual ground active during staging. Neither
      // preparation nor retirement may take ownership of its scene or shapes.
      for (const offset of [[0, 0], source.origin] as const) {
        const host = chamber(scene, physics, survey, source.landId, offset);
        const old = [...physics.getBodies()];
        expect(old).toHaveLength(2);
        const staged = await prepareRoadPage(scene, journal, kit, group, signal, {
          maxBytes: allowance,
        });
        if (staged.kind !== "Ready") throw Error(canonicalJson(staged));
        const { page } = staged;
        const current = () => roadPageCurrent(page, scene, journal, kit, group);
        try {
          expect(current()).toBe(true);
          expect(roadPageCurrent({ ...page }, scene, journal, kit, group)).toBe(false);
          expect(physics.getBodies()).toEqual(old);
          expect(scene.meshes).toHaveLength(2);
          expect(page).toMatchObject({
            frame: source.frame,
            cell: survey.cell,
            origin: source.origin,
            choice: group.choice,
            visualBytes: 2 * 648 + 3 * 4968,
            contactBytes: 2 * 168 + 3 * 1128,
          });
          expect(new Set(page.members.map((m) => m.shape)).size).toBe(5);
          expect(page.members.map((m) => m.owner)).toEqual(group.stock.map((p) => p.owner));
          for (const item of page.members) {
            const part = group.stock.find((p) => p.owner === item.owner);
            if (!part) throw Error("Missing owner");
            const display = item.geometry;
            expect(display.positions.buffer).not.toBe(part.geometry.positions.buffer);
            expect(display.indices).toEqual(part.geometry.indices);
            expect(display.normals).toEqual(part.geometry.normals);
            expect(display.positions).toEqual(
              part.geometry.positions.map((x, i) => x + Number(part.pose.position[i % 3])),
            );
          }
          host.inspect(journal, page, profile.alternate);
          expect(current()).toBe(true);
        } finally {
          host.dispose();
          page.dispose();
          page.dispose();
        }
        expect(current()).toBe(false);
        expect(page.members.every((m) => !m.shape.live)).toBe(true);
        expect(physics.getBodies()).toHaveLength(0);
        expect(scene.meshes).toHaveLength(0);
        expect(scene.transformNodes).toHaveLength(0);
      }
    });
    expect(journal.head()).toBe(retained);
    expect(journal.read()).toBe(before);
  },
  20000,
);

it("rejects cloned issues, foreign Worlds, short budgets and edited native or visual bytes before cooking", async () => {
  const { journal, kit, group, cold } = await recovered(cases[0]);
  await native(async (scene, physics) => {
    const plugin = physics.getPhysicsPlugin();
    const create = vi.spyOn(plugin, "initShape");
    try {
      const stale = { kind: "Rejected", reason: "Stale" };
      expect(await prepareRoadPage(scene, journal, kit, { ...group }, signal)).toEqual(stale);
      expect(await prepareRoadPage(scene, cold(), kit, group, signal)).toEqual(stale);
      expect(
        await prepareRoadPage(scene, journal, kit, group, signal, { maxBytes: allowance - 1 }),
      ).toEqual({ kind: "Rejected", reason: "BudgetExceeded" });
      const part = group.stock.find((p) => p.kind === "lane");
      if (!part) throw Error("No deck");
      const launch = () => prepareRoadPage(scene, journal, kit, group, signal);
      for (const v of [
        part.geometry.positions,
        part.geometry.normals,
        part.geometry.indices,
        part.collision.positions,
        part.collision.indices,
      ]) {
        const old = v.slice();
        v[1] = Number(old[1]) + 1;
        try {
          expect(await launch()).toEqual({ kind: "Rejected", reason: "InvalidStock" });
        } finally {
          v.set(old);
        }
      }
      expect(create).not.toHaveBeenCalled();
      // Revoking the mutable donor after capture cannot move a point of
      // the pending lease; starting again on that edited input must fail.
      const expected = part.geometry.positions.map((x, i) => x + Number(part.pose.position[i % 3]));
      const ready = launch();
      part.geometry.positions.fill(999);
      part.collision.indices.fill(0);
      const staged = await ready;
      if (staged.kind !== "Ready") throw Error(canonicalJson(staged));
      const { page } = staged;
      try {
        expect(page.members.find((p) => p.owner === part.owner)?.geometry.positions).toEqual(
          expected,
        );
        expect(await launch()).toEqual({ kind: "Rejected", reason: "InvalidStock" });
        page.members[0]?.shape.dispose();
        expect(roadPageCurrent(page, scene, journal, kit, group)).toBe(false);
      } finally {
        page.dispose();
      }
      expect(create).toHaveBeenCalledTimes(5);
    } finally {
      create.mockRestore();
    }
  });
}, 20000);

it("releases every actual unbound Havok shape on abort, interrupted handoff or retired recovery", async () => {
  const { journal, kit, group, owner } = await recovered(cases[1]);
  const survey = await read(journal, cases[1], 0.125, kit);
  await native(async (scene, physics) => {
    const host = chamber(scene, physics, survey, group.source.landId, group.source.origin);
    const retained = [...physics.getBodies()];
    const plugin = physics.getPhysicsPlugin();
    const create = vi.spyOn(plugin, "initShape"),
      release = vi.spyOn(plugin, "disposeShape");
    try {
      for (const fault of ["abort", "throw", "stale"] as const) {
        const stop = new AbortController();
        let cooked = 0;
        const work = prepareRoadPage(scene, journal, kit, group, stop.signal, {
          pause: () => {
            if (++cooked === 2) {
              if (fault === "abort") stop.abort(Error("Cancelled preparation"));
              if (fault === "throw") throw Error("Lost window");
              if (fault === "stale") owner.abort();
            }
            return Promise.resolve();
          },
        });
        if (fault === "stale") expect(await work).toEqual({ kind: "Rejected", reason: "Stale" });
        else
          await expect(work).rejects.toThrow(
            fault === "abort" ? "Cancelled preparation" : "Lost window",
          );
        expect(create).toHaveBeenCalledTimes(2);
        expect(release).toHaveBeenCalledTimes(2);
        for (const [shape] of create.mock.calls)
          expect(release.mock.calls.some(([released]) => released === shape)).toBe(true);
        expect(scene.meshes).toHaveLength(2);
        expect(scene.transformNodes).toHaveLength(2);
        expect(physics.getBodies()).toEqual(retained);
        expect(retained.every((b) => !b.isDisposed)).toBe(true);
        create.mockClear();
        release.mockClear();
      }
    } finally {
      create.mockRestore();
      release.mockRestore();
      host.dispose();
    }
  });
}, 20000);
