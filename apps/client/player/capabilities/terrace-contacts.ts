import {
  decodeTerrainContact,
  encodeTerrainContact,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { Vec3, WorldSeed } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import { verifyHallStair } from "@scenurgy/settlement-pack/hall-stair";
import {
  circulationScope,
  installedTerraceCirculation,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import { surveyConstruction } from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import type { WorldJournal } from "@scenurgy/world";
import type { StaticContactPayload, StaticContactPin } from "../../physics/static-contacts";
import { staticContactLimits } from "../../physics/static-contacts/source";
import type { StairFlight } from "../../physics/traversal";
import type { WalkingWorld } from "../grounded-view";
type District = NonNullable<Awaited<ReturnType<typeof restoreCirculation>>>;

const groundOwner = parseDurableId("terraces:survey-ground", "");
const limits = { bytes: 64 * 1024, triangles: 2048, localMetres: 64 } as const;

/** @param district - The freshly restored complete frame, never DOM input.
 * Pin STC1 separately against a new survey from the trusted seed. STC1 decodes to
 * Uint32 indices, regardless of visual batching. Derive the native mesh digest
 * from the *independent* resource, not the decoded candidate it authenticates. */
async function ground(seed: WorldSeed, district: District, signal: AbortSignal) {
  const survey = await surveyConstruction(seed, signal);
  if (
    !survey ||
    !survey.grid.protectedComplete ||
    !survey.access.waterComplete ||
    survey.grid.sourceDigest !== district.terrain.samplerDigest
  )
    return;
  const reference = survey.access.tile.geometry;
  const [expected, candidate, positions, indices] = await Promise.all([
    encodeTerrainContact(reference, limits),
    encodeTerrainContact(district.terrain.geometry, limits),
    sealNumericMeshBuffer(reference.positions),
    sealNumericMeshBuffer(new Uint32Array(reference.indices)),
  ]);
  const collision = await decodeTerrainContact(expected.shape, candidate.bytes, limits);
  return { grid: survey.grid, collision, digest: await canonicalHash({ positions, indices }) };
}

/** This receiver is specific to the circulation binder's sealed *frame-space*
 * contact stream. The normal SDK identity-pose reader must still refuse it.
 * restoreCirculation has rebuilt every occupied binding, checked its exact pose,
 * origin receipt, profile, provider digest and complete mechanical geometry.
 * An absent, foreign or unsupported contributor denies the entire lease. */
async function walking(
  journal: WorldJournal,
  district: District,
  signal: AbortSignal,
): Promise<WalkingWorld | undefined> {
  const head = journal.head(),
    frame = district.terrain.frame;
  const inventory = journal.read().occupancy(frame, 64);
  if (inventory.assets.length !== district.parts.length || inventory.reservations.length) return;
  const bindings = new Map(inventory.assets.map((b) => [b.owner, b]));
  const pins: StaticContactPin[] = [],
    candidates: StaticContactPayload[] = [],
    stairs: StairFlight[] = [];
  for (const { offer, physical, at } of district.parts) {
    const owner = offer.owner,
      asset = owner && bindings.get(owner);
    if (
      !asset ||
      !owner ||
      asset.frame !== frame ||
      asset.recipe.recipeVersion !== 2 ||
      asset.recipe.provider !== offer.provider ||
      physical.frame !== frame ||
      asset.pose.position[0] !== at.x / 1000 ||
      asset.pose.position[2] !== at.z / 1000 ||
      asset.pose.position[1] !== physical.floor / 1000
    )
      return;
    bindings.delete(owner);
    const c = validatePreparedAsset(asset.recipe).construction;
    if (physical.parcel && !physical.mesh && !c.colliders.length) continue;
    const collider = c.colliders[0],
      mesh = physical.mesh;
    if (
      !mesh ||
      mesh.frame !== frame ||
      c.body.kind !== "static" ||
      c.colliders.length !== 1 ||
      !collider ||
      collider.response !== "solid" ||
      collider.shape.kind !== "mesh"
    )
      return;
    // Some installers seal per-solid attribution alongside indexed geometry.
    // First authenticate the complete historical envelope, then project its
    // verified numeric hashes into the narrower current native contact wire.
    const [positions, indices] = await Promise.all([
      sealNumericMeshBuffer(mesh.collision.positions),
      sealNumericMeshBuffer(mesh.collision.indices),
    ]);
    if ((await canonicalHash({ ...mesh.collision, positions, indices })) !== collider.shape.digest)
      return;
    pins.push({ frame, owner, digest: await canonicalHash({ positions, indices }) });
    candidates.push({ frame, owner, collision: mesh.collision });
  }
  if (bindings.size || pins.length >= staticContactLimits.bodies) return;
  for (const edge of district.edges) {
    if (edge.kind !== "circulation:ascentIn") continue;
    const flight = district.parts.find((p) => p.offer.role === edge.from),
      shell = district.parts.find((p) => p.offer.role === edge.to);
    const anchor = shell?.physical.pose;
    if (!flight?.offer.owner || !shell?.offer.owner || !anchor) return;
    const proof = verifyHallStair(anchor, flight.physical.mesh);
    if (proof.kind !== "Verified") return;
    const first = proof.treads[0];
    if (!first) return;
    stairs.push({
      frame,
      lower: shell.offer.owner,
      stair: flight.offer.owner,
      first: [first.fromXmm / 1000, anchor.floorMm / 1000, (first.minZmm + first.maxZmm) / 2000],
      axis: "x",
      direction: 1,
      count: proof.riserCount,
      rise: proof.riseMm / 1000,
      going: proof.goingMm / 1000,
      width: proof.clearWidthMm / 1000,
    });
  }

  // The spawn is a witnessed dry approach, not the camera or a saved transform.
  const incoming = district.transfers?.find((t) => t.arrival)?.arrival;
  const apron = district.parts.find(
    (p) =>
      p.physical.run &&
      !p.physical.run.cut &&
      !p.physical.run.crossesWater &&
      (!incoming || p.offer.owner === incoming),
  );
  const run = apron?.physical.run;
  if (!run || !apron.offer.owner) return;
  const start: Vec3 = [
    (run.start + Math.min(500, (run.end - run.start) / 2)) / 1000,
    apron.physical.floor / 1000 + 1,
    run.z / 1000,
  ];
  const terrain = await ground(head.seed, district, signal);
  if (!terrain) return;
  const { grid } = terrain;
  // Restrict continuous queries to the independently validated interior
  // triangulation on this bank. The river and unmeasured perimeter fans do
  // not become walkable just because the static renderer shows them.
  let left = grid.originXmm,
    right = left + (grid.columns - 1) * grid.spacingMm;
  for (const wet of grid.protected) {
    if (start[0] * 1000 > wet.maxXmm) left = Math.max(left, wet.maxXmm);
    else if (start[0] * 1000 < wet.minXmm) right = Math.min(right, wet.minXmm);
    else return;
  }
  if (left >= right) return;
  const covered = {
    min: [left / 1000, circulationScope.min[1], grid.originZmm / 1000],
    max: [
      right / 1000,
      circulationScope.max[1],
      (grid.originZmm + (grid.rows - 1) * grid.spacingMm) / 1000,
    ],
  } as const;
  pins.push({ owner: groundOwner, frame, digest: terrain.digest });
  candidates.push({ owner: groundOwner, frame, collision: terrain.collision });
  const witness = await canonicalHash({
    profile: 1,
    world: head.world,
    catalog: head.catalog,
    assets: inventory.assets.map((b) => [b.owner, b.recipe.digest]),
    frame,
    covered,
    pins,
    stairs,
  });
  const current = () => !signal.aborted && journal.head() === head;
  if (!current()) return;
  return {
    grant: { frame, epoch: head.writerEpoch, tick: 0, covered, pins },
    witness,
    candidates,
    start,
    startOwner: apron.offer.owner,
    forward: [1, 0],
    stairs,
    current,
  };
}

/** @param journal - Checked player root or cold continuation.
 * @param signal - Attempt lifetime. @returns One independent read for both
 * presentation and contacts. Only this installed lock can prepare the lease.
 * No caller-supplied mesh, row, angle, bookmark or camera contributes a pin. */
export async function readTerraceScene(journal: WorldJournal, signal: AbortSignal) {
  const head = journal.head();
  const district = await restoreCirculation(journal, signal, await installedTerraceCirculation());
  if (!district) return;
  const access = await walking(journal, district, signal);
  signal.throwIfAborted();
  if (journal.head() !== head) return;
  return { district, access };
}
