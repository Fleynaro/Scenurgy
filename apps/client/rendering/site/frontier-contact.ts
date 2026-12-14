import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { Scene } from "@babylonjs/core/scene";
import { parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { Cell, SiteBatch, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierSide as side,
  insideFrontier,
  issuedDensePages,
  measuredStreetCuts,
  dryConnection,
  roadSection,
  roadSurface,
  supportsFrontierArms,
  supportsDryApproaches,
  supportsTributary,
  verifyFrontierStock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { densePageBytes, frontierPacketBytes } from "../../compute/site/packet";
import { createSolidRayQuery, type SolidRayDomain } from "../../physics/physical-ray";
import { BankRetirementFault, cookPair, releasePair } from "../../physics/static-banks";
import { createGroundedTraversal, type GroundPose } from "../../physics/traversal";
import { bakeSiteShape, belongsToSurvey, siteWalker, type SiteGround } from "./native-ground";
import { separateBanks } from "./tributary-contacts";
import { readSiteSurfaces, type SiteContactSource } from "./physical-surfaces";

import { frontierDisplayKeyBytes } from "./display-hash";
import { frontierBasis, inFrontierBasis, type FrontierBasis } from "./frontier-basis";
import type { SignedRoadAnchor, stageRoadMembers } from "./transport/anchor";
import {
  companionPageCurrent,
  expectedCompanions,
  type PreparedCompanionPage,
} from "./companion-page";
import { inspectBank, signedWindowCentre } from "./transport/window";

const blockOwner = (x: number, z: number) => ["frontier", x, z].join(":");
const retainedOwner = "survey:land";

/** @param field - Independently checked signed survey. @param staged -
 * Whether this is a private transport bank with its own fixed frame.
 * @returns Whether ordinary drawn roads must share the native page phase.
 * Derived streets already have that phase. Neither a paired bank nor a
 * spring may borrow this ordinary dry-road contact policy. */
function ordinaryRoadCuts(field: SiteFrontier, staged: boolean) {
  const { plan, ports } = field;
  return (
    !staged &&
    !plan.tributary &&
    !plan.feeders &&
    !plan.avenue &&
    ports.some(({ kind }) => kind === "road")
  );
}
const districtOwner = (name: string) => "district:" + name;

interface Solid {
  readonly shape: ReturnType<typeof bakeSiteShape>;
  readonly owner: DurableId;
}

interface DistrictBearing {
  readonly id: DurableId;
  readonly point: Vec3;
}
const noBearings: readonly DistrictBearing[] = Object.freeze([]);
const missingBearing = "Signed stock has no unambiguous elevated bearing for native verification.";

/** Shapes are independent of bodies. A retained block crossing a floating-origin
 * boundary can rebind exact local contacts without recooking its static tree mesh. */
export interface FrontierSolids {
  readonly cell?: Cell;
  readonly solids: readonly Solid[];
  /** Native input plus any required extra stock, attribution and display copies.
   * The host accounts for the original worker draw separately. */
  readonly bytes: number;
  /** Unmounted display copies, never a replacement for the original terrain. */
  readonly roadBatches?: readonly SiteBatch[];
  /** Raw indexed support, independent of quantization during native cooking. */
  readonly armsCovered: boolean;
  /** Exact canonical block-local owner bearings, all backed by indexed solids. */
  readonly witnesses: readonly DistrictBearing[];
  /** Legacy singleton adapter; never chooses one owner from a plural page. */
  readonly witness?: DistrictBearing;
  /** Release after any active body using these bindings. */ dispose(): void;
}

// A signed field is the specific host admission, not just the plan's address
// grid. Two legitimate deployments can share every street and differ solely
// in which premises they may build there. A witness on one is not transferable
// to the other. No serialized job, mutable tag or matching hash mints this seal.
// Keep it private and weak: retiring a page must not retain the whole survey.
const cooked = new WeakMap<
  FrontierSolids,
  {
    scene: Scene;
    engine: ReturnType<Scene["getPhysicsEngine"]>;
    field: SiteFrontier;
    basis?: FrontierBasis;
    original?: SiteGeometry;
  }
>();

// A parked compound receipt is deliberately NOT an ordinary resident
// clearance. Until a host has checked all pages of one window, it must
// not be able to adopt only the land or ignore a missing road owner.
const staged = new WeakMap<
  FrontierSolids,
  {
    scene: Scene;
    anchor: SignedRoadAnchor;
    original?: SiteGeometry;
    stock?: NonNullable<Awaited<ReturnType<typeof stageRoadMembers>>>;
    current: () => boolean;
  }
>();

/** @param lease - Unbound compound receipt. @param scene - Destination
 * registered at preparation. @param anchor - Current issuance, not just
 * its address. @returns Liveness only, never authority for a pose or draw. */
export function roadStageCurrent(lease: FrontierSolids, scene: Scene, anchor: SignedRoadAnchor) {
  const proof = staged.get(lease);
  return (
    proof?.scene === scene &&
    proof.anchor === anchor &&
    proof.current() &&
    lease.solids.every((s) => s.shape.live)
  );
}

/** @param lease - Original preparation. @param scene - Exact vacant backend.
 * @param anchor - Signed road authority. @returns Every remapped SDK corner
 * is still present, not just the right owner count. Keep this bounded scan
 * at a display barrier, not in the liveness test on every physical query. */
export function roadStageDrawsCurrent(
  lease: FrontierSolids,
  scene: Scene,
  anchor: SignedRoadAnchor,
) {
  return roadStageCurrent(lease, scene, anchor) && staged.get(lease)?.stock?.matches() === true;
}

// The public nomination can travel with a worker request. Its application
// bank key never leaves this cook/inspection path: a reader with a genuine
// anchor plus one exposed shape cannot mount an arbitrary subset of a page.
const twinScopes = new WeakMap<SignedRoadAnchor, object>();

/** @param scene - Private V2 scene. @param anchor - Registered nomination.
 * @param channel - Vacant bank. @param base - Retained original lease.
 * @param centre - Signed address. @param blocks - Complete 5×5 receipt set.
 * @param fence - Optional additional host and epoch lifetime fence.
 * @returns A provisional native inventory only. This does not qualify a
 * supported actor, collision coverage, a rendered view or a pose change. */
export function inspectRoadWindow(
  scene: Scene,
  anchor: SignedRoadAnchor,
  channel: 1 | 2,
  base: FrontierSolids,
  centre: Cell,
  blocks: readonly FrontierSolids[],
  fence?: () => boolean,
) {
  const scope = twinScopes.get(anchor);
  if (!scope) throw Error("Unregistered road window");
  return inspectBank(
    scene,
    anchor,
    channel,
    base,
    centre,
    blocks,
    scope,
    (lease) => roadStageCurrent(lease, scene, anchor),
    fence,
  );
}

/** @param scene - Private native query scene, not the dormant local walker.
 * @param field - Host-verified signed frame. @param geometry - Full worker receipt.
 * @param signal - Lease fence. @param cell - Omit only for the retained survey.
 * @param pause - Cooperatively yield during the original survey's larger readback.
 * @param maxContactBytes - Optional byte allowance left after the verified visual receipt.
 * @param roads - Optional host nomination. A staged group is not a resident lease.
 * @returns Native, unbound shapes. No resident body can observe an incomplete transfer. */
export async function prepareFrontierSolids(
  scene: Scene,
  field: SiteFrontier,
  geometry: SiteGeometry | undefined,
  signal: AbortSignal,
  cell?: Cell,
  pause?: () => Promise<void>,
  maxContactBytes?: number,
  roads?: SignedRoadAnchor,
  companion?: PreparedCompanionPage,
): Promise<FrontierSolids> {
  // The caller may recycle a coordinate array during the worker roundtrip.
  if (roads && cell) cell = Object.freeze([cell[0], cell[1]] as const);
  let attachment: Awaited<ReturnType<typeof stageRoadMembers>>;
  const solids: Solid[] = [];
  let witnesses = noBearings;
  let bytes = 0,
    armsCovered = true;
  let lease: FrontierSolids | undefined;
  const dryCuts = ordinaryRoadCuts(field, !!roads);
  const basis =
    cell && (field.plan.feeders || field.plan.avenue || dryCuts)
      ? frontierBasis(field.plan, cell, dryCuts)
      : undefined;
  let retired = false;
  const dispose = () => {
    if (retired) return;
    retired = true;
    if (lease) {
      cooked.delete(lease);
      staged.delete(lease);
    }
    attachment?.dispose();
    for (const s of solids) releasePair(s.shape);
  };
  try {
    signal.throwIfAborted();
    // The terrain-only path does not import World restoration or SDK road builders.
    const road = roads && (await import("./transport/anchor"));
    signal.throwIfAborted();
    const engine = scene.getPhysicsEngine();
    const dense = issuedDensePages(field);
    if (dense && roads) throw Error("Dense pages have no signed road bank");
    const current = () =>
      !signal.aborted &&
      !scene.isDisposed &&
      scene.getPhysicsEngine() === engine &&
      !!roads &&
      !!road &&
      road.roadAnchorCurrent(roads, field) &&
      (!attachment || attachment.current());
    if (roads && !current()) throw Error("Foreign road anchor");
    let twins: object | undefined;
    if (roads?.paired) {
      twins = twinScopes.get(roads) ?? {};
      twinScopes.set(roads, twins);
    }
    if (roads && road && cell) maxContactBytes = road.roadContactLimit(geometry, maxContactBytes);
    const expected = expectedCompanions(field, cell);
    if (
      expected.length
        ? !companion ||
          companion.contacts.length !== expected.length ||
          expected.some(
            ({ asset }) => !companion.contacts.some(({ owner }) => owner === asset.owner),
          )
        : !!companion
    )
      throw Error("Incomplete signed companion contact census");
    if (companion && (!geometry || roads || !companionPageCurrent(companion, field, geometry)))
      throw Error("Foreign signed companion contact");
    if (!cell && !geometry) throw Error("Missing retained survey");
    if (road && twins && !cell && geometry)
      maxContactBytes = road.retainedContactLimit(geometry, maxContactBytes);
    if (cell && insideFrontier(field, cell) !== !geometry)
      throw Error("Incorrect retained coverage");
    if (geometry) {
      const original = field.plan;
      const plots = (cell && field.growth?.plots(cell)) || [];
      if (plots.length > 1 && !dense) throw Error("Unlinked plural signed native page");
      if (dense && cell) {
        // Direct native callers cannot spend unbounded bytes merely because
        // they have no renderer to provide the remaining page reservation.
        const left =
          densePageBytes - frontierPacketBytes(geometry) - frontierDisplayKeyBytes(geometry);
        maxContactBytes = Math.min(maxContactBytes ?? left, left);
      }
      // A non-solid channel is not established by an empty Havok ray:
      // the actual indexed wet section must still meet both bank faces.
      if (cell && original.tributary && !supportsTributary(field, cell, geometry))
        throw Error("Broken signed tributary section");
      if (cell && !verifyFrontierStock(field, cell, geometry))
        throw Error("Unverified signed stock geometry");
      const coverage = cell
        ? { size: side, cellSize: original.cellSize, placed: plots.map(({ item }) => item) }
        : original;
      const copies = twins ? 2 : 1;
      const allowance =
        maxContactBytes === undefined
          ? undefined
          : copies === 2
            ? Math.floor(maxContactBytes / 2)
            : maxContactBytes;
      const measured = await readSiteSurfaces(geometry, coverage, signal, pause, allowance);
      signal.throwIfAborted();
      if (!measured || scene.isDisposed) throw Error("Unverified continuation contacts");
      if (
        (original.feeders || original.avenue || original.blockStreets) &&
        !supportsDryApproaches(
          field,
          geometry,
          measured.contacts.find((p) => p.owner === null),
          cell,
        )
      )
        throw Error(
          original.avenue ? "Missing indexed avenue support" : "Missing indexed feeder support",
        );
      if (cell) armsCovered = supportsFrontierArms(field, cell, geometry);
      const banks =
        cell && original.tributary
          ? separateBanks(field, cell, geometry, measured.contacts, allowance)
          : undefined;
      const contacts = banks?.contacts ?? measured.contacts;
      if (plots.length) {
        const checked: DistrictBearing[] = [];
        for (const { item } of plots) {
          const own = contacts.find((p) => p.owner === item.id);
          const point = own && upperFace(own, item.y);
          if (point)
            checked.push(
              Object.freeze({
                id: parseDurableId(districtOwner(item.id), ""),
                point: Object.freeze(point),
              }),
            );
        }
        if (dense && checked.length !== plots.length) throw Error(missingBearing);
        witnesses = Object.freeze(checked);
      }
      if (banks) {
        if (roads || basis) throw Error("A spring cannot issue paired streets");
        bytes += banks.reserve;
      }
      for (const p of contacts) bytes += copies * (p.positions.byteLength + p.indices.byteLength);
      if (roads && road) {
        attachment = await road.stageRoadMembers(
          roads,
          scene,
          field,
          cell,
          geometry,
          measured,
          signal,
          (maxContactBytes ?? 0) - bytes,
          pause,
          twins,
        );
        signal.throwIfAborted();
        if (!current()) throw Error("Retired road staging");
      }
      for (const p of contacts) {
        const name =
          p.owner === null
            ? cell
              ? blockOwner(...cell)
              : retainedOwner
            : cell
              ? districtOwner(p.owner)
              : "site:" + p.owner;
        const owner = parseDurableId(name, "");
        // Plain dry pages just decoded exclusive native buffers. No paired
        // attachment, bank reader or subsequent witness keeps those vertices.
        const source = basis
          ? inFrontierBasis(p, basis, dryCuts ? "native-scratch" : "preserve")
          : p;
        const cook = () => bakeSiteShape(scene, source);
        const shape = twins ? cookPair(scene, twins, owner, cook) : cook();
        solids.push(Object.freeze({ owner, shape }));
      }
    }
    if (companion) {
      const phaseBytes = basis?.shift.some((v) => v !== 0)
        ? companion.contacts.reduce((n, s) => n + s.contact.positions.byteLength, 0)
        : 0;
      const required = companion.contactBytes + phaseBytes;
      if (
        !geometry ||
        !companionPageCurrent(companion, field, geometry) ||
        companion.contacts.some(({ owner }) => solids.some((s) => s.owner === owner)) ||
        (maxContactBytes !== undefined && bytes + required > maxContactBytes)
      )
        throw Error("Expired or oversized signed companion");
      for (const { owner, contact } of companion.contacts) {
        const source = basis ? inFrontierBasis(contact, basis, "preserve") : contact;
        solids.push(Object.freeze({ owner, shape: bakeSiteShape(scene, source) }));
      }
      bytes += required;
    }
    if (attachment) {
      const owners = new Set(solids.map((s) => s.owner));
      if (attachment.solids.some((s) => owners.has(s.owner)))
        throw Error("Ambiguous road contact owner");
      bytes += attachment.bytes;
    }
    // Copy the caller's coordinates and freeze descriptors, not Havok handles.
    // The same lease can still move between windows of this field until disposal.
    lease = Object.freeze({
      ...(cell && { cell: Object.freeze([cell[0], cell[1]] as const) }),
      witnesses,
      ...(witnesses.length === 1 && witnesses[0] && { witness: witnesses[0] }),
      ...(attachment && { roadBatches: attachment.batches }),
      solids: Object.freeze(attachment ? solids.concat(attachment.solids) : solids),
      bytes,
      armsCovered,
      dispose,
    });
    if (roads) {
      signal.throwIfAborted();
      if (!current()) throw Error("Stale road preparation");
      staged.set(lease, {
        scene,
        anchor: roads,
        current,
        ...(!cell && geometry && { original: geometry }),
        ...(attachment && { stock: attachment }),
      });
    } else
      cooked.set(lease, {
        scene,
        engine: scene.getPhysicsEngine(),
        field,
        ...(!cell && geometry && { original: geometry }),
        ...(basis && { basis }),
      });
    return lease;
  } catch (error) {
    dispose();
    throw error;
  }
}

export interface FrontierReady {
  readonly ground: SiteGround;
  readonly centre: Cell;
  readonly origin: Cell;
  /** Nominal block centre in the published local display and contact frame. */
  readonly shift: Cell;
  readonly roads: number;
  readonly water: number;
  readonly joined: number;
  readonly bodies: number;
  /** Distinct installed street structures with their own physical owner. */
  readonly premises: number;
  /** Actual residents only. A cooked outer-rim owner is not yet a verified ray hit. */
  readonly districtOwners: readonly { readonly id: string; readonly measured: boolean }[];
}

// Rejected replacements can have the same public epoch. Only this private
// reservation, never the integer epoch, elects its live channel.
interface Reservation {
  readonly epoch: number;
}
// Only an owner formed by the actual native service can resolve its
// display key. A callback returning a stamp, or a stamp copied from an
// earlier attempt, cannot claim a visual handoff.
type Restriction = (identity: Reservation) => AbortSignal | undefined;
const selections = new WeakMap<Restriction, () => Reservation | undefined>();
/** @param veto - Extra frame fence of an installed physical pair.
 * @returns Current identity only. There is no setter or promotion here. */
export function selectedRoadTurn(veto: Restriction) {
  return selections.get(veto)?.();
}
interface Resident {
  readonly ready: FrontierReady;
  readonly blocks: readonly FrontierSolids[];
  readonly reservation?: Reservation;
}
interface Prospect {
  readonly reservation: Reservation;
  readonly prior: Resident | undefined;
  readonly previous: GroundPose;
  readonly next: Resident;
  readonly pose: GroundPose;
}

interface Carry {
  readonly centre: Vec3;
  readonly origin: Cell;
  readonly support: DurableId;
  readonly tick: number;
}

// Only live controllers can nominate a crossing. There is no restore
// from a DOM position, raw actor pose, checkpoint's camera or role hint.
function capture(ground: SiteGround, origin: Cell): Carry | undefined {
  const s = ground.current(),
    p = ground.controller.snapshot();
  if (!p || !s.covered || p.frame !== s.frame || p.epoch !== s.epoch || p.tick > s.tick) return;
  return { centre: p.centre, support: p.support, tick: s.tick, origin };
}

function accept(ground: SiteGround, origin: Cell, anchor: Carry): boolean {
  const s = ground.current();
  if (!s.covered) return false;
  // Subtract origins before translating the small offset, keeping the
  // signed traveller's sub-metre progress even far from the first survey.
  const [x, y, z] = anchor.centre;
  const centre: Vec3 = [x + (anchor.origin[0] - origin[0]), y, z + (anchor.origin[1] - origin[1])];
  return ground.controller.adopt(s, { centre, support: anchor.support }).kind === "Placed";
}

/** @param scene - One dedicated private, static, right-handed query scene.
 * @param field - Verified retained layout, independent of generated triangle tags.
 * @param base - Original contacts once. @param current - Exact World/session authority.
 * @param local - Optional exact survey walker. Revalidate it on initial entry,
 * every subsequent rebase, a rollback and an explicit return to the survey.
 * @param nomination - Paired optional cold road nomination. Requires an
 * exact live walker and a complete candidate containing that cell. Both banks
 * stay isolated through native and draw challenges; no earlier body is
 * withdrawn before the new pose and epoch can be published together.
 * @param election - Optional ADDITIONAL restriction for the owner of a
 * private two-window display. Receives only an inert identity, never a
 * prospect or a callable promotion. It can veto, not grant coverage.
 * @returns A synchronous physical handoff: bind, measure and only then publish. Failed
 * ordinary candidates restore their previous contacts before returning.
 * The scene is never shared with the orbit walker. */
export function frontierContacts(
  scene: Scene,
  field: SiteFrontier,
  base: FrontierSolids,
  current: () => boolean,
  local?: SiteGround,
  nomination?: SignedRoadAnchor,
  election?: Restriction,
) {
  const backend = scene.getPhysicsEngine();
  if (!(backend instanceof PhysicsEngine)) throw Error("Missing Havok V2 scene");
  const physics = backend;
  if (
    !scene.useRightHandedSystem ||
    physics.getPluginVersion() !== 2 ||
    physics.getBodies().length ||
    base.cell ||
    !base.solids.length
  )
    throw Error("Unavailable regional native scene");
  const pitch = field.plan.cellSize;
  // A station at the low edge owns the quad on its high side. Inset one whole
  // station to exclude both the unowned low strip and neighbouring cover overhangs.
  const radius = 2,
    extent = ((radius + 0.5) * side - 1) * pitch;
  const frame = parseDurableId("site:continuation", "");
  if (
    nomination &&
    (!nomination.paired ||
      !local ||
      nomination.field !== field ||
      !roadStageCurrent(base, scene, nomination))
  )
    throw Error("Foreign signed road survey");
  const original = nomination ? staged.get(base)?.original : cooked.get(base)?.original;
  const authority = () =>
    current() &&
    (!nomination || roadStageCurrent(base, scene, nomination)) &&
    (!local || (!!original && belongsToSurvey(local, field.plan, original)));
  if (local && !authority()) throw Error("Foreign survey walker");
  const dryCuts = ordinaryRoadCuts(field, !!nomination);
  let rejection: string | undefined;
  let epoch = 0,
    changing = false,
    closed = false;
  if (election && !nomination) throw Error("Unpaired road election");
  let active: Resident | undefined;
  // The optional renderer holds its outgoing bank through the first
  // complete render. This is NOT a third placement or a reusable permit.
  let retiring: Resident | undefined;
  let awaiting: Reservation | undefined;
  let reserved: Reservation | undefined;
  if (election) {
    if (selections.has(election)) throw Error("Duplicate frame restriction");
    selections.set(election, () => active?.reservation);
  }
  let pending: Prospect | undefined;
  let held: Set<FrontierSolids> | undefined;

  // The outer owner, not this adapter, pays for these receipts. Do not
  // release their contact leaves or allow another attempt on this scene
  // after an ambiguous backend removal, even with an empty public list.
  function quarantine(blocks: readonly FrontierSolids[]) {
    held ??= new Set([base]);
    for (const page of blocks) held.add(page);
    rejection = "Uncertain native retirement; retain road pages";
  }
  // Checking the exact vector needs no body. A malformed second receipt must
  // not tear down the already active ordinary frame just to reject it.
  function verifyWindow(centre: Cell, blocks: readonly FrontierSolids[]) {
    const check = (resource: FrontierSolids) => {
      if (nomination) {
        if (!roadStageCurrent(resource, scene, nomination)) throw Error("Foreign staged road page");
        return;
      }
      const proof = cooked.get(resource);
      if (!proof) throw Error("Missing native path support");
      if (proof.scene !== scene || proof.engine !== physics || proof.field !== field)
        throw Error("Foreign regional contact authority");
      if (resource.solids.some((s) => !s.shape.live)) throw Error("Expired native shape");
    };
    // Check even when the retained mesh happens to be outside Float32 reach.
    // An empty terrain receipt or a matching ray alone cannot certify provenance.
    check(base);
    const expected = new Set<string>();
    for (let z = -radius; z <= radius; z++)
      for (let x = -radius; x <= radius; x++)
        expected.add([centre[0] + x, centre[1] + z].join(":"));
    for (const b of blocks) {
      if (
        !b.cell ||
        !expected.delete(b.cell.join(":")) ||
        insideFrontier(field, b.cell) !== (b.solids.length === 0)
      )
        throw Error("Foreign physical block");
      const plots = field.growth?.plots(b.cell) ?? [];
      // Preserve the original singleton diagnostic, then establish custody
      // before comparing the actual vector to this possibly different World.
      if (plots.length === 1 && !b.witness) throw Error(missingBearing);
      check(b);
      if (
        expectedCompanions(field, b.cell).some(
          ({ asset }) => b.solids.filter((s) => s.owner === asset.owner).length !== 1,
        )
      )
        throw Error("Saved companion absent from the resident page");
      if (
        b.witnesses.length !== plots.length ||
        !b.witnesses.every(({ id }, i) => {
          const plot = plots[i];
          return !!plot && id === districtOwner(plot.item.id);
        }) ||
        b.witness !== (plots.length === 1 ? b.witnesses[0] : undefined)
      )
        throw Error(missingBearing);
    }
    if (expected.size) throw Error("Uncovered physical block");
  }

  function bind(
    centre: Cell,
    blocks: readonly FrontierSolids[],
    carry?: Carry,
    reservation?: Reservation,
  ): FrontierReady {
    if (
      !authority() ||
      closed ||
      scene.isDisposed ||
      scene.getPhysicsEngine() !== physics ||
      (nomination ? !reservation || reservation !== reserved : physics.getBodies().length !== 0)
    )
      throw Error("Expired physical window");
    verifyWindow(centre, blocks);
    const { origin, shift } = frontierBasis(field.plan, centre, dryCuts),
      version = reservation?.epoch ?? ++epoch;
    if (nomination) {
      Object.freeze(origin);
      Object.freeze(shift);
    }
    const coverage = {
      min: [shift[0] - extent, -64, shift[1] - extent] as Vec3,
      max: [shift[0] + extent, 256, shift[1] + extent] as Vec3,
    };
    if (nomination) {
      Object.freeze(coverage.min);
      Object.freeze(coverage.max);
      Object.freeze(coverage);
    }
    const covered = (x: number, z: number) =>
      Math.max(Math.abs(x - shift[0]), Math.abs(z - shift[1])) < extent;
    const nodes: TransformNode[] = [],
      bodies: PhysicsBody[] = [],
      shapes: Solid["shape"][] = [],
      owners = new Map<PhysicsBody, DurableId>();
    let bank: ReturnType<typeof inspectRoadWindow> | undefined;
    const deck = nomination && blocks.find((b) => !!b.roadBatches);
    const proof = deck && staged.get(deck)?.stock;
    let retired = false,
      tick = carry?.tick ?? 0,
      controller: SiteGround["controller"] | undefined;
    // A candidate never borrows the active epoch. The next stamp is
    // usable privately while forming its pose, then only after publication.
    const fence = () =>
      !retired &&
      !closed &&
      (reservation
        ? reservation === reserved || reservation === active?.reservation
        : epoch === version) &&
      authority() &&
      !scene.isDisposed &&
      scene.getPhysicsEngine() === physics;
    const now = (): SolidRayDomain => {
      const valid = bank
        ? bank.current()
        : fence() &&
          physics.getBodies().length === bodies.length &&
          bodies.every((b, i) => !b.isDisposed && b.shape === shapes[i] && shapes[i]?.live);
      return {
        frame,
        epoch: version,
        tick,
        owners: bank?.owners ?? owners,
        covered: valid ? coverage : undefined,
      };
    };
    const dispose = () => {
      if (retired) return;
      retired = true;
      controller?.dispose();
      bank?.dispose();
      for (const body of bodies) body.dispose();
      for (const node of nodes) node.dispose();
      owners.clear();
    };
    const attach = (resource: FrontierSolids, x: number, z: number) => {
      const basis = cooked.get(resource)?.basis;
      for (const { shape, owner } of resource.solids) {
        const node = new TransformNode("frontier contact", scene);
        nodes.push(node);
        if (basis) node.position.set(basis.origin[0] - origin[0], 0, basis.origin[1] - origin[1]);
        else node.position.set(x, 0, z);
        node.computeWorldMatrix(true);
        const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
        bodies.push(body);
        shapes.push(shape);
        body.shape = shape;
        owners.set(body, owner);
      }
    };
    try {
      if (nomination) {
        if (!proof?.matches()) throw Error("Missing authenticated road draw");
        bank = inspectRoadWindow(
          scene,
          nomination,
          version % 2 === 1 ? 1 : 2,
          base,
          centre,
          blocks,
          fence,
        );
        proof.challenge(bank.owners, origin);
      } else {
        // Never place a far-away retained object into a Float32 simulation.
        const reach = (field.plan.size * pitch) / 2 + extent + pitch;
        if (Math.max(Math.abs(origin[0]), Math.abs(origin[1])) <= reach)
          attach(base, -origin[0], -origin[1]);
        for (const b of blocks)
          if (b.cell)
            attach(
              b,
              (b.cell[0] - centre[0]) * side * pitch,
              (b.cell[1] - centre[1]) * side * pitch,
            );
      }
      if (!now().covered) throw Error("Expired regional contacts");
      const ray = createSolidRayQuery(scene, now, 1, siteWalker.endpointError);
      const measuredDistricts = new Map<string, boolean>();
      let roads = 0,
        water = 0,
        joined = 0;
      // The 3 cm half-ray is shorter than the 4.5 cm path lift. Bare soil exposed
      // by a missing road therefore cannot pass as coverage for the actual path.
      const probe = (x: number, z: number, y: number, owner?: string, cutPeer?: string) => {
        if (!covered(x, z)) return false;
        const result = ray({ ...now(), from: [x, y + 0.03, z], to: [x, y - 0.03, z] });
        if (owner !== undefined) {
          // Havok quantizes cooked triangle vertices. Four millimetres covers that
          // local-grid error but is still under one tenth of the road lift.
          if (
            result.kind !== "Hit" ||
            (result.owner !== owner && result.owner !== cutPeer) ||
            Math.abs(result.position[1] - y) > 0.004 ||
            result.normal[1] < 0.85
          )
            throw Error("Missing native path support");
          roads++;
        } else {
          if (result.kind !== "Miss") throw Error("Flooded port is rigid");
          water++;
        }
        return true;
      };
      const { pathHalf } = roadSection(pitch);
      const inner = Math.min(siteWalker.radius + siteWalker.skinMetres, pathHalf / 3);
      // The backend can open a gap between independently cooked signed
      // blocks even if the indexed stock looks joined. Derived approaches
      // additionally require their full indexed halves before cooking.
      const approaches = field.plan.feeders || field.plan.avenue;
      for (const b of blocks) {
        if (!b.cell || !b.solids.length) continue;
        const owner = blockOwner(...b.cell);
        for (const bearing of b.witnesses) {
          const [u, y, v] = bearing.point;
          const x = u + (b.cell[0] - centre[0]) * side * pitch + shift[0],
            z = v + (b.cell[1] - centre[1]) * side * pitch + shift[1];
          // The outer inset is intentionally outside the portable query cover.
          // Its shapes are cooked and indexed, but only probed as they move in.
          const measured = covered(x, z);
          if (measured) {
            const hit = ray({ ...now(), from: [x, y + 0.05, z], to: [x, y - 0.05, z] });
            if (hit.kind !== "Hit" || hit.owner !== bearing.id)
              throw Error("Missing signed owner contact");
          }
          // A shared foundation has two independently cooked pieces and two
          // required local probes, but a single durable identity. A verified
          // physical hit on either covered piece establishes owner presence.
          const id = bearing.id.slice("district:".length);
          measuredDistricts.set(id, measured || measuredDistricts.get(id) === true);
        }
        for (let j = 0; j < side; j++)
          for (let i = 0; i < side; i++) {
            const u = b.cell[0] * side + i,
              v = b.cell[1] * side + j;
            const t = field.sample(u, v);
            if (!t.port) continue;
            // Subtract integer origins before multiplying to retain sub-metre precision.
            const x = (u + 0.5 - (centre[0] + 0.5) * side) * pitch + shift[0],
              z = (v + 0.5 - (centre[1] + 0.5) * side) * pitch + shift[1];
            const measured =
              t.road && field.plan.blockStreets ? measuredStreetCuts(field, u, v) : undefined;
            if (!measured)
              probe(x, z, t.road ? roadSurface(t.y, false) : t.y, t.road ? owner : undefined);
            else if (measured.station)
              probe(
                x + measured.station[0],
                z + measured.station[1],
                roadSurface(t.y, false),
                owner,
              );
            if ((!approaches && !dryCuts) || (i !== side - 1 && j !== side - 1)) continue;
            // East and south only: every visible block edge is visited once.
            for (const [dx, dz] of [
              [1, 0],
              [0, 1],
            ] as const) {
              if ((dx ? i : j) !== side - 1) continue;
              const peer = field.sample(u + dx, v + dz);
              // Plain stations share an issued dry outlet ID and grade, not
              // just two adjacent road flags. A different port never gains a
              // junction through this handoff. Derived arms keep their own
              // checked connection policy, including a legitimate avenue turn.
              if (
                !(approaches
                  ? dryConnection(field.plan, t.port, peer.port)
                  : t.road &&
                    peer.road &&
                    !t.water &&
                    !peer.water &&
                    t.port === peer.port &&
                    t.y === peer.y)
              )
                continue;
              const other = blockOwner(b.cell[0] + dx, b.cell[1] + dz);
              const top = roadSurface(t.y, false);
              // A raster cell can contain only a sliver of the physical walk,
              // or none at all. Probe both owners and the cut itself across
              // the real joined interval, never across an empty dry setback.
              // Every panel remains mandatory in supportsDryApproaches.
              const interval = dx ? measured?.east : measured?.south;
              if (interval === null) continue;
              const mid = interval ? (interval[0] + interval[1]) / 2 : 0;
              const radius = interval ? Math.min(inner, (interval[1] - interval[0]) / 4) : inner;
              for (const lane of [-radius, 0, radius]) {
                const a = x + dx * pitch * 0.5 + dz * (mid + lane),
                  c = z + dz * pitch * 0.5 + dx * (mid - lane);
                // Five millimetres separates the ownership probes from
                // the quantized cut. A tie is valid ONLY on the cut itself.
                probe(a - dx * 0.005, c - dz * 0.005, top, owner);
                probe(a, c, top, owner, other);
                probe(a + dx * 0.005, c + dz * 0.005, top, other);
              }
            }
          }
      }
      // The two approach halves meet one half-pitch from the old hub. Each
      // half is split down the middle into two lanes, each triangulated on a
      // diagonal. Probe inside both triangles at mid-run: one point toward the
      // centreline and one just inside the outer rim. A lost triangle can
      // otherwise leave the centreline intact but drop a walker's shoulder.
      const outer = pathHalf - siteWalker.skinMetres,
        middle = (pathHalf + pitch / 2) / 2;
      const rails = [-outer, -inner, inner, outer];
      for (const p of field.ports) {
        const x = (p.at[0] + 0.5 - (centre[0] + 0.5) * side) * pitch + shift[0],
          z = (p.at[1] + 0.5 - (centre[1] + 0.5) * side) * pitch + shift[1];
        const dry = p.kind === "road",
          y = dry ? roadSurface(p.y, false) : p.y;
        // The old hub remains on the survey. The block containing the first
        // exterior station owns BOTH missing half-arms, even on a negative
        // boundary. A neighbouring piece at the same height cannot lend them.
        const [dx, dz] = p.out;
        const owner = dry
          ? blockOwner(Math.floor((p.at[0] + dx) / side), Math.floor((p.at[1] + dz) / side))
          : undefined;
        let crossing = [0, 0.42, 0.49, 0.51, 0.58, 1].every((t) =>
          probe(x + dx * pitch * t, z + dz * pitch * t, y, t === 0 && dry ? retainedOwner : owner),
        );
        // Eight extra contact rays per fully visible dry seam, not per
        // station, terrain triangle or frame. These are bounded probes of
        // the signed stock, not a proof of arbitrary continuous geometry.
        if (crossing && dry)
          for (const distance of [middle, pitch - middle])
            for (const offset of rails)
              if (
                !probe(x + dx * distance + dz * offset, z + dz * distance - dx * offset, y, owner)
              )
                crossing = false;
        if (crossing) joined++;
      }
      // The native probes also exercise the cooked shape and its transform.
      // They cannot exclude a sub-probe notch in the original indexed stock.
      if (blocks.some((b) => !b.armsCovered)) throw Error("Missing native path support");
      controller = createGroundedTraversal(scene, now, siteWalker);
      const ground: SiteGround = {
        controller,
        current: now,
        advance: () => {
          tick++;
        },
        dispose,
      };
      if (carry && !accept(ground, origin, carry)) throw Error("Unverified carried support");
      if (bank && (!proof?.matches() || !bank.current())) throw Error("Retired road candidate");
      if (!bank && !now().covered) throw Error("Expired regional contacts");
      const districtOwners = Array.from(measuredDistricts, ([id, measured]) => ({ id, measured }));
      districtOwners.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      return {
        ground,
        centre,
        origin,
        shift,
        roads,
        water,
        joined,
        premises: districtOwners.length,
        districtOwners,
        bodies: bank?.count ?? bodies.length,
      };
    } catch (error) {
      if (!nomination) dispose();
      else {
        if (error instanceof BankRetirementFault) quarantine(blocks);
        try {
          dispose();
        } catch {
          quarantine(blocks);
        }
      }
      throw error;
    }
  }

  /** Retire only a detached paired row. A failed cleanup is not a failed
   * selection: the live actor and its stamp must never be reconstructed.
   * @param row - Displaced or unused native lease; shapes belong to the host. */
  function retire(row?: Resident) {
    if (!row) return;
    try {
      row.ready.ground.dispose();
    } catch {
      quarantine(row.blocks);
    }
  }

  /** Invalidate the private capability before running any disposal callback. */
  function discard() {
    const candidate = pending;
    pending = reserved = undefined;
    retire(candidate?.next);
  }

  function release() {
    closed = true;
    if (changing) return;
    const departing = active;
    active = undefined;
    if (!nomination) departing?.ready.ground.dispose();
    else {
      discard();
      retire(departing);
      retire(retiring);
      retiring = awaiting = undefined;
    }
  }

  // This is only an entry check. Native callbacks can change both lifetime
  // and quarantine while a guarded operation is on the stack.
  const canEnter = () => !closed && !changing && !held;

  /** @param work - Synchronous, owner-only operation. The latch covers even
   * the initial authority read and final cleanup. A reentrant close revokes
   * immediately but waits for the native stack to unwind before teardown.
   * @returns Nothing on a stale, busy or quarantined owner. */
  function guarded<T>(work: () => T) {
    if (!canEnter()) return;
    changing = true;
    try {
      return work();
    } catch (error) {
      discard();
      if (!held) rejection = error instanceof Error ? error.message : "Unverified road candidate";
      return;
    } finally {
      changing = false;
      if (closed) release();
    }
  }

  /** @param trial - This service's one complete standby. Revalidate the
   * actual prior pose, not just equal coordinates. A stationary controller
   * can advance a tick without replacing the pose, so compare BOTH clocks.
   * @returns True only at this synchronous barrier, never permission to move. */
  function intact(trial: Prospect) {
    if (!nomination || !local || pending !== trial || trial.prior !== active) return false;
    const { next, previous, pose, reservation } = trial;
    const carrier = active?.ready.ground ?? local;
    const deck = next.blocks.find((b) => !!b.roadBatches);
    if (!deck || !roadStageDrawsCurrent(deck, scene, nomination)) return false;
    const candidate = next.ready.ground.current();
    const prior = carrier.current();
    return (
      !!candidate.covered &&
      !!prior.covered &&
      candidate.epoch === reservation.epoch &&
      candidate.tick === pose.tick &&
      prior.epoch === previous.epoch &&
      prior.frame === previous.frame &&
      prior.tick === pose.tick &&
      carrier.controller.snapshot() === previous &&
      next.ready.ground.controller.snapshot() === pose &&
      !held &&
      !closed &&
      reserved === reservation &&
      active === trial.prior
    );
  }

  /** @param centre - Requested signed cell. @param blocks - Complete paid
   * 5x5 set, including the exact recovered road. No borrowed controller,
   * partial transfer, or independently chosen pose can stand in for bind().
   * @returns The private standby. Caller must own the synchronous latch. */
  function prepare(centre: Cell, blocks: readonly FrontierSolids[]): Prospect {
    if (
      !nomination ||
      !local ||
      !authority() ||
      blocks.length !== 25 ||
      !signedWindowCentre(centre)
    )
      throw Error("Missing complete road carry");
    const prior = active;
    const carrier = prior?.ready.ground ?? local;
    const previous = carrier.controller.snapshot();
    const carry = capture(carrier, prior?.ready.origin ?? [0, 0]);
    if (!carry || !previous) throw Error("No live supported traveller");
    const incoming = Object.freeze([...blocks]);
    const reservation = Object.freeze({ epoch: (prior?.reservation?.epoch ?? 0) + 1 });
    reserved = reservation;
    const ready = bind(
      Object.freeze([centre[0], centre[1]] as const),
      incoming,
      carry,
      reservation,
    );
    const next = { ready, blocks: incoming, reservation };
    const pose = ready.ground.controller.snapshot();
    if (!pose || pose.support !== carry.support || pose.tick !== carry.tick) {
      retire(next);
      throw Error("Lost supported transfer");
    }
    const trial = { reservation, prior, previous, next, pose };
    pending = trial;
    if (!intact(trial)) throw Error("Stale traveller during road handoff");
    rejection = undefined;
    return trial;
  }

  /** @param trial - Verified owner-private candidate. Return detached immutable
   * evidence and a single-use discard capability only. No handle, channel,
   * approval callback or method that can select this prospect escapes. */
  function observation(trial: Prospect) {
    const { reservation, pose } = trial;
    const { centre, origin, bodies, roads, water, joined } = trial.next.ready;
    return Object.freeze({
      centre,
      origin,
      pose,
      bodies,
      roads,
      water,
      joined,
      /** Revalidate, dropping a stale prospect instead of reviving it later. */
      current: () =>
        guarded(() => {
          if (!pending || pending.reservation !== reservation) return false;
          if (!intact(pending)) throw Error("Stale road review");
          return true;
        }) ?? false,
      /** @returns True on the sole successful relinquishment. Later calls
       * cannot retire a replacement, even if its proposed epoch matches. */
      discard: () =>
        guarded(() => {
          if (!pending || pending.reservation !== reservation) return false;
          discard();
          return !held;
        }) ?? false,
    });
  }

  const paired =
    nomination &&
    Object.freeze({
      /** @param centre - Signed centre. @param blocks - Owner's exact live pages.
       * @returns Nonpublishing preflight, or nothing. Discard before another
       * demand. Existing admission always performs its own full fresh bind. */
      prepare: (centre: Cell, blocks: readonly FrontierSolids[]) =>
        guarded(() => (pending || election ? undefined : observation(prepare(centre, blocks)))),
      /** @param identity - Actual selected turn, not an older paint event.
       * @returns False on ambiguous retirement. Never undo the election. */
      rendered: (identity: object) =>
        guarded(() => {
          if (!election || identity !== awaiting || identity !== active?.reservation) return false;
          const previous = retiring;
          retiring = awaiting = undefined;
          retire(previous);
          return !held;
        }) ?? false,
      /** Existing page charges to KEEP until native scene teardown. Includes
       * the retained input, and counts each exact shared lease only once. */
      get quarantine() {
        if (!held) return;
        const pages = held;
        let bytes = 0;
        for (const page of pages) bytes += page.bytes;
        return Object.freeze({
          count: pages.size,
          bytes,
          owns: (page: FrontierSolids) => pages.has(page),
        });
      },
    });
  /** @param centre - Complete signed window address.
   * @param blocks - Charged inputs retained across the synchronous callback.
   * @param demand - Optional exact window permit, distinct from World authority.
   * @returns True only after native verification and the original demand both survive. */
  function admitOrdinary(
    centre: Cell,
    blocks: readonly FrontierSolids[],
    demand?: () => boolean,
  ): boolean {
    if (!canEnter()) return false;
    changing = true;
    const ownsWorld = () => !closed && authority();
    const wanted = () => ownsWorld() && (!demand || demand()) && !closed;
    try {
      if (!wanted()) return false;
      if (issuedDensePages(field)) {
        try {
          verifyWindow(centre, blocks);
        } catch (error) {
          rejection = error instanceof Error ? error.message : "Unverified regional contacts";
          return false;
        }
      }
      const old = active;
      const carry = local && capture(old?.ready.ground ?? local, old?.ready.origin ?? [0, 0]);
      if (local && !carry) {
        rejection = "No live supported traveller";
        return false;
      }
      if (!wanted()) return false;

      // Ordinary windows use one native bank. Temporarily unbind the old
      // bodies, not their paid shapes, and remeasure them on rollback.
      active = undefined;
      let candidate: FrontierReady | undefined;
      let oldRemoved = false;
      try {
        old?.ready.ground.dispose();
        oldRemoved = true;
        if (!wanted()) throw Error("Retired regional demand");
        candidate = bind(centre, blocks, carry);
        if (!wanted()) throw Error("Retired regional demand");
        active = { ready: candidate, blocks };
        rejection = undefined;
        return true;
      } catch (error) {
        rejection = error instanceof Error ? error.message : "Unverified regional contacts";
        try {
          candidate?.ground.dispose();
          // Nothing may be published after uncertain removal or a failed
          // rebind. The displaced epoch is never resurrected.
          if (!oldRemoved) closed = true;
          if (old && ownsWorld() && !closed)
            active = { ready: bind(old.ready.centre, old.blocks, carry), blocks: old.blocks };
        } catch {
          closed = true;
        }
        return false;
      }
    } finally {
      changing = false;
      if (closed) release();
    }
  }

  return {
    ...(paired && { paired }),
    admit(centre: Cell, blocks: readonly FrontierSolids[], demand?: () => boolean): boolean {
      if (nomination)
        return (
          guarded(() => {
            if (pending || awaiting) return false;
            const trial = prepare(centre, blocks);
            const { prior, next, reservation } = trial;
            if (election) {
              const demand = election(reservation);
              if (!demand || !intact(trial) || demand.aborted || closed || held)
                throw Error("Retired joined display");
              retiring = prior;
              awaiting = reservation;
            }
            // This is a local binding, not an observable setter. It elects
            // the owner, support, pose and previously sealed draw key together.
            // No caller can publish an earlier inspection result.
            active = next;
            pending = reserved = undefined;
            if (!election) retire(prior);
            return true;
          }) ?? false
        );
      return admitOrdinary(centre, blocks, demand);
    },
    /** @returns Whether the reverse transfer to the original bounded
     * lease has been remeasured. On success retire this window immediately.
     * An unavailable floor leaves both controllers at their prior poses. */
    returnToSurvey(): boolean {
      if (election || !local || !active || closed || changing || pending || held || !authority())
        return false;
      const anchor = capture(active.ready.ground, active.ready.origin);
      if (!anchor || !accept(local, [0, 0], anchor)) return false;
      release();
      return true;
    },
    get rejection() {
      return rejection;
    },
    get ready() {
      return active?.ready.ground.current().covered ? active.ready : undefined;
    },
    dispose: release,
  };
}

/** @param source - Verified rigid triangles of one signed owner.
 * @param grade - Verified elevation of the signed earthwork.
 * @returns Centroid of the largest upward XZ projection. A centroid lies
 * inside the indexed face even if a roof is pitched or a lot is concave.
 * Reading bounds or sampling the lot centre could miss a real courtyard. */
function upperFace(source: SiteContactSource, grade: number): Vec3 | undefined {
  const { positions: p, indices } = source;
  let best: Vec3 | undefined;
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = Number(indices[i]) * 3,
      b = Number(indices[i + 1]) * 3,
      c = Number(indices[i + 2]) * 3;
    const x = Number(p[a]),
      z = Number(p[a + 2]);
    const y =
      (Number(p[b + 2]) - z) * (Number(p[c]) - x) - (Number(p[b]) - x) * (Number(p[c + 2]) - z);
    // A floor slab can tie the entire graded ground at y=grade. Never
    // infer a building from that nondeterministic nearest-hit tie. Both
    // endpoints of this 10 cm segment must also clear the 45 mm road lift.
    if (y > area && Math.min(Number(p[a + 1]), Number(p[b + 1]), Number(p[c + 1])) > grade + 0.1) {
      area = y;
      best = [
        (x + Number(p[b]) + Number(p[c])) / 3,
        (Number(p[a + 1]) + Number(p[b + 1]) + Number(p[c + 1])) / 3,
        (z + Number(p[b + 2]) + Number(p[c + 2])) / 3,
      ];
    }
  }
  return best;
}
