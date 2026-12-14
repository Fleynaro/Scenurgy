import { expect } from "vitest";
import { canonicalHash, canonicalJson, type Vec3 } from "@scenurgy/contracts";
import { buildFrontierBlock, frontierSide } from "@scenurgy/settlement-pack/frontier";
import { sitePartAtFace } from "@scenurgy/settlement-pack";
import { WorldJournal, type WorldReplayCheckpoint } from "@scenurgy/world";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import { restoreBookmarkedPlayer } from "../../../apps/client/player/checkpoint";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { frontierBasis } from "../../../apps/client/rendering/site/frontier-basis";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { native } from "../physics/static-contact-scene";

/** Headless storage seam only. Every renderer and journal proof below is the
 * ordinary application implementation; no mock packet, terrain or Asset.Bind. */
export async function continueSaved(saved: WorldReplayCheckpoint, viewpoint?: GroundViewpoint) {
  const immutable = structuredClone(saved);
  const digest = await canonicalHash(immutable);
  const open = await restoreBookmarkedPlayer({
    readSlot(slot) {
      expect(slot).toBe("player.terrain");
      return Promise.resolve({
        digest,
        head: immutable.head,
        generation: 1,
        ...(viewpoint && { viewpoint }),
      });
    },
    async restore(key, original, child) {
      expect(key).toBe(digest);
      expect(await canonicalHash(immutable)).toBe(digest);
      return WorldJournal.recover(original, structuredClone(immutable)).fork(child);
    },
  });
  if (!open) throw Error("Ordinary Continue recipient did not open");
  return open;
}

/** @param saved - Actual reviewed ordinary F11 result with a native SDK owner.
 * Exercise the officially catalog-selected cold entry and the same two
 * rendering/native stages that the real signed page uses. */
export async function inspectOrdinaryCompanionContinue(saved: WorldReplayCheckpoint) {
  const lease = new AbortController(),
    signal = lease.signal;
  const player = await continueSaved(saved);
  const kit = await siteForLock(saved.head.catalog);
  const checked = await readPlayerSiteCompanions(player.capability, player.journal, signal);
  if (!checked) throw Error("Ordinary cold Player view did not verify the owner census");
  const member = checked.members[0];
  if (!member) throw Error("An adopted fixture disappeared from the retained view");
  expect(checked.members).toHaveLength(1);
  expect(player.journal.head().parent?.revision).toBe(2);
  const actual = player.journal.read().asset(member.asset.owner);
  expect(canonicalJson(member.asset)).toBe(canonicalJson(actual));
  // A cloned descriptor does not carry the real read's lifetime.
  expect(() => planCompanionField({ ...checked }, kit)).toThrow("Foreign signed companion");
  const field = planCompanionField(checked, kit);
  if (field.kind !== "Planned") throw Error("Expected the authenticated original street");
  const base = buildFrontierBlock(field, member.cell).geometry;
  if (!base?.batches[0]) throw Error("Missing actual installed signed page");
  expect(base.owners).toHaveLength(0);
  const first = base.batches[0],
    position = first.positions.slice();
  position[0] = Number(position[0]) + 0.0625;
  const foreign = {
    ...base,
    batches: [{ ...first, positions: position }, ...base.batches.slice(1)],
  };
  await expect(
    prepareCompanionPage(field, member.cell, foreign, 1024 * 1024, signal),
  ).rejects.toThrow(/different signed page/u);
  const page = await prepareCompanionPage(field, member.cell, base, 1024 * 1024, signal);
  if (!page) throw Error("The authorized companion didn't reach its normal page");
  expect(await page.verify()).toBe(true);
  expect(
    page.display.every((draw) => draw.parts.every((part) => part.owner === member.asset.owner)),
  ).toBe(true);

  await native(async (scene) => {
    await expect(prepareFrontierSolids(scene, field, base, signal, member.cell)).rejects.toThrow(
      "Incomplete signed companion",
    );
    const materials = new Map(
      page.display.map((p) => [p.material, new PBRMaterial(p.material, scene)]),
    );
    const meshes = page.display.map((b) => {
      const mesh = new Mesh("saved-sdk-fixture", scene),
        mat = materials.get(b.material);
      if (!mat) throw Error("Missing native PBR finish");
      upload(mesh, b, mat);
      expect(sitePartAtFace(b, 0)?.owner).toBe(member.asset.owner);
      expect(mesh.getTotalIndices()).toBe(b.indices.length);
      return mesh;
    });
    const solids = await prepareFrontierSolids(
      scene,
      field,
      base,
      signal,
      member.cell,
      undefined,
      2 * 1024 * 1024,
      undefined,
      page,
    );
    const admitted = solids.solids.find(({ owner }) => owner === member.asset.owner);
    if (!admitted) throw Error("Native signed page dropped the committed owner");
    expect(admitted.shape.live).toBe(true);
    const node = new TransformNode("page-local-body", scene);
    // Same rounded native phase as frontierContacts, now re-expressed
    // in this page's nominal display-local frame for the test ray.
    const cuts =
      !field.plan.tributary &&
      !field.plan.feeders &&
      !field.plan.avenue &&
      field.ports.some((p) => p.kind === "road");
    const {
      shift: [sx, sz],
    } = frontierBasis(field.plan, member.cell, cuts);
    node.position.set(-sx, 0, -sz);
    node.computeWorldMatrix(true);
    const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
    try {
      body.shape = admitted.shape;
      const dim = (frontierSide * field.plan.cellSize) / 2,
        stamp = { frame: member.asset.frame, tick: 1, epoch: 1 };
      const ray = createSolidRayQuery(
        scene,
        () => ({
          ...stamp,
          covered: { min: [-dim, -64, -dim], max: [dim, 256, dim] },
          owners: new Map([[body, member.asset.owner]]),
        }),
        8,
        1e-5,
      );
      const p = page.contact.positions;
      let highest = 0;
      for (let box = 8; box < p.length / 3; box += 8)
        if (Number(p[(box + 4) * 3 + 1]) > Number(p[(highest + 4) * 3 + 1])) highest = box;
      const coord = (axis: 0 | 1 | 2) =>
        0.2 * Number(p[(highest + 4) * 3 + axis]) +
        0.3 * Number(p[(highest + 6) * 3 + axis]) +
        0.5 * Number(p[(highest + 7) * 3 + axis]);
      // Interior point on the highest roof face, not a shared diagonal
      // or a ray starting inside another part of the same native body.
      const x = coord(0),
        y = coord(1),
        z = coord(2);
      const from: Vec3 = [x, y + 0.15, z],
        to: Vec3 = [x, y - 0.1, z];
      expect(ray({ ...stamp, from, to })).toMatchObject({ kind: "Hit", owner: member.asset.owner });
    } finally {
      body.dispose();
      node.dispose();
      solids.dispose();
      for (const mesh of meshes) mesh.dispose();
      for (const m of materials.values()) m.dispose();
    }
  });
  lease.abort();
  expect(await page.verify()).toBe(false);
  const [firstBatch, append] = saved.batches;
  if (!firstBatch || !append || append.events.length !== 2)
    throw Error("Missing exact authored archive");
  // Syntactically replayable with an intact normalized terminal role, but
  // missing its durable bound asset. The official reader must not open an
  // apparently complete bare terrain rather than report the missing member.
  const missing: WorldReplayCheckpoint = {
    ...saved,
    head: { ...saved.head, nextSequence: saved.head.nextSequence - 1 },
    batches: [
      firstBatch,
      {
        ...append,
        nextSequence: append.nextSequence - 1,
        events: append.events.filter((e) => e.kind !== "Asset.Bind"),
      },
    ],
  };
  const incomplete = await continueSaved(missing);
  await expect(
    readPlayerSiteCompanions(
      incomplete.capability,
      incomplete.journal,
      new AbortController().signal,
    ),
  ).resolves.toBeUndefined();
}
