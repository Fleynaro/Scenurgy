import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it, vi } from "vitest";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { occupiedAssetBounds } from "@scenurgy/world";
import { frontierPacketBytes, geometryBytes } from "../../../apps/client/compute/site/packet";
import {
  prepareFrontierSolids,
  roadStageCurrent,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  anchorRoadGroup,
  roadContactLimit,
} from "../../../apps/client/rendering/site/transport/anchor";
import { matchesRoadSurvey } from "../../../apps/client/rendering/site/transport/source";
import { native } from "../physics/static-contact-scene";
import { roadHost } from "./road-stage-fixture";

const cases = [
  { seed: 37071017, yaw: 2, alternate: false },
  { seed: 8329769, yaw: 3, alternate: true },
] as const;
const signal = new AbortController().signal;
type Host = Awaited<ReturnType<typeof roadHost>>;

/** @param world - Independently retained World captures. @param stage - Unmounted
 * dual page. Compare all individual drawn corners after pose, range labels and
 * normals, not just triangle counts or a union envelope hiding the lower street. */
function verifyMembers(world: Host, stage: FrontierSolids) {
  const { group, journal } = world;
  const draws = stage.roadBatches;
  if (!draws) throw Error("No staged road display");
  expect(stage.solids.map((s) => s.owner)).toEqual([
    group.source.landId,
    ...group.stock.map((m) => m.owner),
  ]);
  expect(draws).toHaveLength(8); // two decks plus two PBR families for each of three piers
  for (const member of group.stock) {
    const row = journal.read().asset(member.owner);
    const shape = stage.solids.find((s) => s.owner === member.owner)?.shape;
    if (!row || !shape) throw Error("Missing published owner");
    const bounds = occupiedAssetBounds(row);
    expect(shape.getBoundingBox().minimum.asArray()).toEqual(bounds.min);
    expect(shape.getBoundingBox().maximum.asArray()).toEqual(bounds.max);
    const mesh = member.geometry;
    const actual: number[] = [],
      labels: string[] = [];
    for (const draw of draws.filter((b) => b.parts[0]?.owner === member.owner)) {
      expect(draw.parts.every((p) => p.owner === member.owner)).toBe(true);
      for (const p of draw.parts) {
        const slot = member.construction.slots.find((s) => s.part === p.part);
        if (!slot) throw Error("Missing part");
        expect(draw.material).toBe(slot.substance === "site:Steel" ? "metal" : "stone");
        for (let n = p.firstFace; n < p.firstFace + p.faceCount; n++) labels.push(p.part);
      }
      for (const index of draw.indices) {
        expect(draw.colors[4 * index + 3]).toBe(1);
        for (let k = index * 3; k < index * 3 + 3; k++)
          actual.push(Number(draw.positions[k]), Number(draw.normals[k]));
      }
    }
    const reference: number[] = [];
    for (const i of mesh.indices)
      for (let k = 3 * i; k < 3 * i + 3; k++)
        reference.push(
          Number(mesh.positions[k]) + Number(row.pose.position[k % 3]),
          Number(mesh.normals[k]),
        );
    expect(actual).toEqual(reference);
    expect(labels).toEqual(
      mesh.surfaces.flatMap((s) => Array.from({ length: s.indexCount / 3 }, () => s.slot)),
    );
  }
  return geometryBytes(draws);
}

it.each(cases)(
  "parks a complete original plus worker ground and published stock at yaw $yaw",
  async (sample) => {
    const host = await roadHost(sample);
    const { journal, head, anchor, geometry, original, worker, plan, kit, group, request } = host;
    const { field, cell } = anchor;
    try {
      expect(() => anchorRoadGroup(journal, kit, group, { plan: { ...plan }, request })).toThrow(
        /Foreign/,
      );
      expect(() => anchorRoadGroup(journal, kit, { ...group }, host)).toThrow(/Expired/);
      await native(async (scene, physics) => {
        const prepare = (budget?: number) =>
          prepareFrontierSolids(scene, field, geometry, signal, cell, undefined, budget, anchor);
        const prior = await prepareFrontierSolids(
          scene,
          field,
          original,
          signal,
          undefined,
          undefined,
          undefined,
          anchor,
        );
        const staged = await prepare();
        try {
          expect(roadStageCurrent(prior, scene, anchor)).toBe(true);
          expect(roadStageCurrent(staged, scene, anchor)).toBe(true);
          expect(roadStageCurrent({ ...staged }, scene, anchor)).toBe(false);
          expect(roadStageCurrent(staged, scene, { ...anchor })).toBe(false);
          expect(prior.roadBatches).toBeUndefined();
          expect(prior.solids.map((s) => s.owner)).toEqual(["survey:land"]);
          const aliases = verifyMembers(host, staged);
          const ordinary = await prepareFrontierSolids(scene, field, geometry, signal, cell);
          try {
            expect(roadStageCurrent(ordinary, scene, anchor)).toBe(false);
            expect(ordinary.solids.map((s) => s.owner)).toEqual([group.source.landId]);
            expect(staged.bytes).toBe(ordinary.bytes + 16200 + 3720 + 5 * 4096 + 128 + aliases);
            const allowance = roadContactLimit(geometry, Number.MAX_SAFE_INTEGER);
            expect(allowance + frontierPacketBytes(geometry) + 128).toBe(3 * 1024 * 1024);
            expect(staged.bytes).toBeLessThan(allowance);
          } finally {
            ordinary.dispose();
          }
          const exact = await prepare(staged.bytes);
          expect(exact.bytes).toBe(staged.bytes);
          exact.dispose();
          const drop = vi.spyOn(physics.getPhysicsPlugin(), "disposeShape");
          try {
            // The independent colours and range records, not just stock bytes,
            // must fit; never keep four owners or swap a smaller presentation.
            await expect(prepare(staged.bytes - 1)).rejects.toThrow(/allowance/);
            expect(drop).toHaveBeenCalledTimes(5);
            expect(roadStageCurrent(staged, scene, anchor)).toBe(true);
          } finally {
            drop.mockRestore();
          }
          expect(physics.getBodies()).toHaveLength(0);
          expect(scene.meshes).toHaveLength(0);
          expect(worker.detached()).toBe(true);
          expect(journal.head()).toBe(head);
          host.owner.abort();
          expect(roadStageCurrent(prior, scene, anchor)).toBe(false);
          expect(roadStageCurrent(staged, scene, anchor)).toBe(false);
        } finally {
          prior.dispose();
          staged.dispose();
          staged.dispose();
        }
        expect(staged.solids.every((s) => !s.shape.live)).toBe(true);
      });
    } finally {
      host.dispose();
    }
  },
  20000,
);

/** @param source - Retained or signed worker result. @param part - One
 * measured stream. @returns A still well-formed but different road or soil. */
function shifted(source: SiteGeometry, part: string) {
  const copy = structuredClone(source);
  for (const draw of copy.batches) {
    const range = draw.parts.find((p) => p.part === part);
    if (!range) continue;
    const y = 3 * Number(draw.indices[range.firstFace * 3]) + 1;
    draw.positions[y] = Number(draw.positions[y]) + 0.015625;
    return copy;
  }
  throw Error("Missing stock");
}

it("rejects changed old paving, new land, physical-only disagreement and retired staging", async () => {
  const host = await roadHost(cases[1]);
  const { field, cell } = host.anchor;
  try {
    const receipt = await readSiteSurfaces(
      host.geometry,
      { placed: [], cellSize: host.plan.cellSize, size: 8 },
      signal,
    );
    const earth = receipt?.contacts.find((p) => p.owner === null);
    if (!earth) throw Error("Missing real contacts");
    const verify = () =>
      matchesRoadSurvey(host.group, host.journal, host.kit, cell, host.geometry, earth);
    expect(await verify()).toBe(true);
    earth.indices.fill(0);
    expect(await verify()).toBe(false);
    await native(async (scene, physics) => {
      const create = vi.spyOn(physics.getPhysicsPlugin(), "initShape");
      const release = vi.spyOn(physics.getPhysicsPlugin(), "disposeShape");
      try {
        for (const [geometry, address] of [
          [shifted(host.original, "path"), undefined],
          [shifted(host.geometry, "ground"), cell],
          [shifted(host.geometry, "path"), cell],
        ] as const)
          await expect(
            prepareFrontierSolids(
              scene,
              field,
              geometry,
              signal,
              address,
              undefined,
              undefined,
              host.anchor,
            ),
          ).rejects.toThrow(/road ground/);
        await expect(
          prepareFrontierSolids(
            scene,
            { ...field },
            host.geometry,
            signal,
            cell,
            undefined,
            undefined,
            host.anchor,
          ),
        ).rejects.toThrow(/Foreign/);
        expect(create).not.toHaveBeenCalled();
        const life = new AbortController();
        const stop = () => {
          if (create.mock.calls.length === 3) life.abort(Error("Lost foreground"));
          return Promise.resolve();
        };
        await expect(
          prepareFrontierSolids(
            scene,
            field,
            host.geometry,
            life.signal,
            cell,
            stop,
            undefined,
            host.anchor,
          ),
        ).rejects.toThrow(/Lost foreground/);
        expect(create).toHaveBeenCalledTimes(3);
        expect(release).toHaveBeenCalledTimes(3);
        expect(physics.getBodies()).toHaveLength(0);
        expect(scene.meshes).toHaveLength(0);
      } finally {
        release.mockRestore();
        create.mockRestore();
      }
    });
  } finally {
    host.dispose();
  }
}, 20000);
