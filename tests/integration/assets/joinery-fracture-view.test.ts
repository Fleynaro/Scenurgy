import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { expect, it } from "vitest";
import {
  sealAssetRecipe,
  validatePreparedAsset,
  type AssetOperation,
  type BuildRequest,
  type GeometryBatch,
  type PreparedAsset,
  type ProviderControl,
} from "@scenurgy/asset-sdk";
import { projectJoineryFracture, type JoineryFractureRequest } from "@scenurgy/asset-runtime";
import {
  parseDurableId,
  parseLocalId,
  canonicalHash,
  type Vec3,
  type WorldSeed,
} from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/generation";
import {
  WorldJournal,
  type AssetBinding,
  type MutationGrant,
  type ProposalVerifier,
} from "@scenurgy/world";
import { loadWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import {
  createStaticOpticalRays,
  type OpticalStamp,
} from "../../../apps/client/perception/static-rays";
import {
  activateSolidBody,
  type SolidBodyLease,
} from "../../../apps/client/physics/primitive-physics";
import { chairFixture } from "./chair-fixture";

const id = (value: string) => parseDurableId("stock:" + value, "");
const owner = id("original");
const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
const coverage = { min: [-2, 0, -1], max: [2, 2, 3] } as const;
const offset = [0, 0, 1.8] as const;

/** @param part - Real isolated member geometry. @returns A central witness inside the original stock. */
function centre(part: GeometryBatch): Vec3 {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < part.positions.length; i += 3) {
    for (const axis of [0, 1, 2] as const) {
      const value = part.positions[i + axis] ?? NaN;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
}

/** @param build - Actual rendered stock. @param first - Validated triangle offset.
 * @returns One ray targeting the barycentre from outside the newly separated stock. */
function capRay(build: GeometryBatch, first: number) {
  const point = (i: number) => Vector3.FromArray(build.positions, 3 * (build.indices[i] ?? NaN));
  const a = point(first),
    b = point(first + 1),
    c = point(first + 2);
  const outward = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
  const p = a
    .add(b)
    .add(c)
    .scale(1 / 3)
    .add(new Vector3(...offset));
  const tuple = (d: Vector3): Vec3 => [d.x, d.y, d.z];
  return { from: tuple(p.add(outward.scale(0.05))), to: tuple(p.subtract(outward.scale(0.005))) };
}

/** @param op - Exact installed recipe operation. @param request - Captured rebuild job.
 * @param control - Local owning fence. @returns The fully validated reference mesh. */
async function materialize(
  op: AssetOperation,
  request: BuildRequest<PreparedAsset>,
  control: ProviderControl,
) {
  const result = await op.build(request, control);
  if (result.kind !== "Witness") throw Error("Missing installed stock geometry");
  return result.value;
}

/** @param request - Real trusted preparation. @param type - Bound actual catalog type.
 * @param frame - Existing sound fixture floor. @param seed - World seed.
 * @param verify - Normal independent F11 verifier.
 * @returns Cold-recovered original asset; no fracture has been published. */
async function retained(
  request: BuildRequest<PreparedAsset>,
  type: string,
  frame: AssetBinding["frame"],
  seed: WorldSeed,
  verify: ProposalVerifier,
) {
  const recipe = request.prepared;
  const { world, timeline } = request.token;
  const genesis = {
    world,
    timeline,
    catalog: recipe.catalog,
    seed,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  } as const;
  const journal = new WorldJournal(genesis);
  const binding = { schemaVersion: 1, owner, pose, frame, recipe } satisfies AssetBinding;
  const grant: MutationGrant = {
    world,
    timeline,
    continuity: id("continuity"),
    genesisTypes: [type],
    subjectGenesis: [],
    destroyIds: [],
    roles: ["stock"],
    assetBindings: [
      { owner, frame, provider: recipe.provider, packageDigest: recipe.packageDigest },
    ],
  };
  const command = {
    world,
    timeline,
    commandId: id("genesis"),
    catalog: recipe.catalog,
    hash: await canonicalHash([owner, recipe.digest, pose]),
  };
  const a = journal.begin(command, grant);
  if (a.kind !== "Attempt") throw Error("Expected ordinary writer attempt");
  const ready = await journal.prepare(
    a.attempt,
    {
      events: [
        { kind: "Entity.Genesis", entity: { id: owner, types: [type] } },
        { kind: "Asset.Bind", binding },
      ],
      bindings: { stock: owner },
    },
    verify,
  );
  journal.commit(ready);
  return {
    grant,
    command,
    cold: WorldJournal.recover(
      { ...genesis, seed },
      structuredClone(journal.captureRootCheckpoint()),
    ),
  };
}

it.each([
  {
    type: "chair",
    provider: "interior:joineryChair",
    concrete: "interior:Chair",
    params: { style: "ladder", lean: 0.18, width: 0.54, depth: 0.49 },
    loose: "lowerSlat",
  },
  {
    type: "table",
    provider: "interior:joineryTable",
    concrete: "interior:Table",
    params: { style: "trestle", width: 2.05, depth: 0.92, surfaceHeight: 0.81 },
    loose: "stretcher",
  },
])(
  "verifies the real $type joint faces and a finite solid/optical opening from its cold installed stock",
  async (d) => {
    const f = await chairFixture();
    const open = async () =>
      (await loadWorkerAssetRegistry(f.manifests, f.input.catalog, f.control.signal)).open(
        d.type,
        d.provider,
        { setting: "test:home" },
      );
    const op = await open();
    const initial = await op.prepare({ ...f.input, params: d.params }, f.control);
    if (initial.kind !== "Witness") throw Error("Expected pinned prepared stock");
    const build = {
      level: 0,
      token: f.input.token,
      prepared: initial.value,
      budget: { ...f.input.budget, work: 1_250_000 },
    } satisfies BuildRequest<PreparedAsset>;
    const floor = { frame: f.input.frame, height: 0, min: [-2, -2], max: [2, 2] } as const;
    const placed = { ...f.input, pose, floor };
    const apertureTarget = parseLocalId(d.loose, "");
    const intact = await materialize(op, build, f.control);
    const originalPiece = intact.geometry.find((mesh) => mesh.id === apertureTarget + ".mesh");
    if (!originalPiece) throw Error("Missing visible source stock");
    const [x, y] = centre(originalPiece);
    const aperture = {
      min: [x - 0.011, y - 0.005, -0.4],
      max: [x + 0.011, y + 0.005, 0.4],
    } as const;
    const actualFloor = measureStaticPlacement(build.prepared, intact, placed);
    if (actualFloor.kind !== "Witness") throw Error("Missing verified original solid support");
    expect(actualFloor.contacts.length).toBeGreaterThanOrEqual(2);
    const graph = build.prepared.construction.fracture;
    if (graph.kind !== "local") throw Error("Missing installed piece graph");
    const links = graph.bonds.filter((link) => link.pieces.includes(apertureTarget));
    expect(links).toHaveLength(2);
    const request: JoineryFractureRequest = {
      aperture,
      effect: {
        owner,
        amount: 1,
        target: { kind: "local", weights: links.map((b) => ({ bond: b.id, weight: 1 })) },
        supports: actualFloor.contacts.map((port) => ({ port, state: "fixed" })),
      },
      move: [{ firstPiece: apertureTarget, offset }],
    };
    const before = await projectJoineryFracture(op, build, request, f.control);
    if (before.kind !== "Witness") throw Error("Physical projection was " + before.reason);
    const { cold, command, grant } = await retained(
      build,
      d.concrete,
      f.input.frame,
      f.input.seed,
      async ({ after }) => {
        const accepted = after.asset(owner);
        if (!accepted) return false;
        const prepared = validatePreparedAsset(accepted.recipe);
        return (
          measureStaticPlacement(
            prepared,
            await materialize(op, { ...build, prepared }, f.control),
            placed,
          ).kind === "Witness"
        );
      },
    );
    const retainedAsset = cold.read().asset(owner);
    if (!retainedAsset) throw Error("Cold writer lost the underlying recipe");
    const coldBuild = { ...build, prepared: validatePreparedAsset(retainedAsset.recipe) };
    const coldOp = await open();
    const projection = await projectJoineryFracture(coldOp, coldBuild, request, f.control);
    expect(projection).toEqual(before);
    if (projection.kind !== "Witness") throw Error("Missing cold projection");
    expect(projection.value.fragments).toHaveLength(2);
    expect(projection.value.caps.map((cap) => cap.bond)).toEqual(links.map((b) => b.id).sort());
    const loose = projection.value.fragments.find((member) =>
      member.pieces.includes(apertureTarget),
    );
    if (!loose) throw Error("Missing detached rigid stock view");
    const mesh = loose.built.geometry[0];
    if (!mesh) throw Error("Missing reattributed original stock");
    expect(mesh.positions).toEqual(originalPiece.positions);
    expect(mesh.indices).toEqual(originalPiece.indices);
    const cap = projection.value.caps[0];
    const first = cap?.firstIndices[0];
    if (!cap || first === undefined) throw Error("Missing actual pre-existing cap triangle");
    expect(loose.prepared.construction.slots.find((s) => s.id === cap.slot)?.appearance).toBe(
      "interior:endGrain",
    );
    const opticalStamp: OpticalStamp = {
      world: command.world,
      timeline: command.timeline,
      frame: f.input.frame,
      worldRevision: cold.head().revision,
      tick: 5,
      snapshotEpoch: 1,
    };
    const originalOptics = createStaticOpticalRays(
      opticalStamp,
      [coverage],
      [{ id: owner, pose, prepared: build.prepared, built: intact, thinSheets: [] }],
    );
    const fragments = projection.value.fragments.map((member, i) => ({
      id: id("proof" + String(i)),
      pose: { ...pose, position: member.offset },
      prepared: member.prepared,
      built: member.built,
      thinSheets: [],
    }));
    const openedOptics = createStaticOpticalRays(opticalStamp, [coverage], fragments);
    expect(openedOptics({ expected: opticalStamp, ...capRay(mesh, first) })).toMatchObject({
      kind: "Blocked",
      surface: { part: cap.part, slot: cap.slot },
    });

    const rays = [-1, 0, 1].flatMap((u) =>
      [-1, 0, 1].map((v) => {
        const p = x + u * 0.01,
          q = y + v * 0.0045;
        return { from: [p, q, -0.4] as const, to: [p, q, 0.4] as const };
      }),
    );
    for (const ray of rays) {
      expect(originalOptics({ expected: opticalStamp, ...ray })).toMatchObject({
        kind: "Blocked",
        surface: { part: apertureTarget },
      });
      expect(openedOptics({ expected: opticalStamp, ...ray })).toMatchObject({
        kind: "Clear",
        transmission: 1,
      });
    }
    // Native Havok gets only solid primitives. A transparent/relabelled or
    // deleted visual triangle cannot change or fabricate these contact results.
    const wasm = new Uint8Array(
      await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const native = await HavokPhysics({ wasmBinary: wasm.buffer });
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const leases: SolidBodyLease[] = [];
    try {
      scene.useRightHandedSystem = true;
      expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native))).toBe(true);
      const physics = scene.getPhysicsEngine();
      if (!physics) throw Error("Expected actual pinned Havok");
      const foot = build.prepared.construction.supports.find((port) =>
        actualFloor.contacts.includes(port.id),
      );
      if (!foot) throw Error("Missing independently verified foot port");
      const sole = intact.geometry.find((draw) => draw.id === foot.part + ".mesh");
      if (!sole) throw Error("Missing independently measured foot surface");
      const [fx, , fz] = centre(sole);
      const floorRay = () => physics.raycast(new Vector3(fx, -0.03, fz), new Vector3(fx, 0.01, fz));
      const occupied = new TransformNode("intact", scene);
      const initialLease = activateSolidBody(occupied, build.prepared.construction, 256);
      leases.push(initialLease);
      for (const ray of rays)
        expect(physics.raycast(new Vector3(...ray.from), new Vector3(...ray.to)).hasHit).toBe(true);
      expect(floorRay().hasHit).toBe(true);
      expect(floorRay().hitPointWorld.y).toBeCloseTo(0, 5);
      initialLease.dispose();
      for (const f of fragments) {
        const node = new TransformNode(f.id, scene);
        node.position = new Vector3(...f.pose.position);
        leases.push(activateSolidBody(node, f.prepared.construction, 256));
      }
      for (const ray of rays)
        expect(physics.raycast(new Vector3(...ray.from), new Vector3(...ray.to)).hasHit).toBe(
          false,
        );
      expect(floorRay().hasHit).toBe(true);
      expect(floorRay().hitPointWorld.y).toBeCloseTo(0, 5);
      const target = capRay(mesh, first);
      expect(physics.raycast(new Vector3(...target.from), new Vector3(...target.to)).hasHit).toBe(
        true,
      );
    } finally {
      for (const lease of leases) lease.dispose();
      scene.dispose();
      engine.dispose();
    }

    const fixed = projection.value.fragments.find((part) => part !== loose)?.pieces[0];
    if (!fixed) throw Error("Missing fixed frame");
    const foul = { ...request, move: [...request.move, { firstPiece: fixed, offset }] };
    const fence = cold.snapshot();
    const attempt = cold.begin({ ...command, commandId: id("negative-gap-proof") }, grant);
    if (attempt.kind !== "Attempt") throw Error("Expected negative proof attempt");
    const refuse: ProposalVerifier = async ({ before }) => {
      if (before.asset(owner)?.recipe.digest !== coldBuild.prepared.digest) return false;
      return (await projectJoineryFracture(coldOp, coldBuild, foul, f.control)).kind === "Witness";
    };
    await expect(
      cold.prepare(attempt.attempt, { events: [], bindings: { stock: owner } }, refuse),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    expect(cold.read()).toBe(fence.view);
    expect(cold.head()).toBe(fence.head);
    expect(cold.outcome(id("negative-gap-proof"))).toBeUndefined();

    // A larger claimed aperture includes actual adjoining stock even though
    // all nine small-centred rays above miss. The finite-prism proof must fail.
    const tooWide: JoineryFractureRequest = {
      ...request,
      aperture: { ...aperture, min: [-1.2, aperture.min[1], aperture.min[2]] },
    };
    expect(await projectJoineryFracture(coldOp, coldBuild, tooWide, f.control)).toEqual({
      kind: "Unknown",
      reason: "IncompleteContext",
    });
    // Corrupt one native mate's boundary without changing its descriptor,
    // its slot or any extrema. An open skin cannot certify a buried face.
    const bc = links.find((link) => link.id === cap.bond);
    const mate = bc?.pieces.find((piece) => piece !== cap.part);
    if (!mate) throw Error("Missing real covered mate");
    const openMate = {
      async build(req: BuildRequest<PreparedAsset>, control: ProviderControl) {
        const native = await materialize(coldOp, req, control);
        const geometry = native.geometry.map((row) => {
          if (row.id !== mate + ".mesh") return row;
          const surface = row.surfaces[0];
          if (!surface || row.surfaces.length !== 1) throw Error("Expected unsplit mate slot");
          const indices = row.indices.slice(3);
          return { ...row, indices, surfaces: [{ ...surface, indexCount: indices.length }] };
        });
        return { kind: "Witness", value: { ...native, geometry } } as const;
      },
    };
    expect(await projectJoineryFracture(openMate, coldBuild, request, f.control)).toEqual({
      kind: "Unknown",
      reason: "IncompleteContext",
    });

    const { digest, ...body } = coldBuild.prepared;
    const unrelated = body.construction.slots.find(
      (p) => p.part !== apertureTarget && !links.some((b) => b.pieces.includes(p.part)),
    );
    if (!unrelated) throw Error("Expected a real but unconnected slot");
    const forged = await sealAssetRecipe({
      ...body,
      construction: {
        ...body.construction,
        fracture: {
          ...graph,
          bonds: graph.bonds.map((b) => (b.id === cap.bond ? { ...b, cap: unrelated.id } : b)),
        },
      },
    });
    expect(forged.digest).not.toBe(digest);
    expect(
      await projectJoineryFracture(coldOp, { ...coldBuild, prepared: forged }, request, f.control),
    ).toEqual({ kind: "Unknown", reason: "Unsupported" });
    expect(
      await projectJoineryFracture(
        coldOp,
        { ...coldBuild, budget: { ...coldBuild.budget, work: projection.value.work - 1 } },
        request,
        f.control,
      ),
    ).toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
  },
);
