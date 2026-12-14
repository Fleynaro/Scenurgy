import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Scene } from "@babylonjs/core/scene";
import type { DurableId } from "@scenurgy/contracts";
import type { SolidRayDomain } from "./physical-ray";

type Leaf = PhysicsShapeMesh & { readonly live: boolean };
type Bank = 1 | 2;
type Owners = SolidRayDomain["owners"];
interface Pair {
  readonly scene: Scene;
  readonly physics: PhysicsEngine;
  readonly scope: object;
  readonly owner: DurableId;
  readonly second: Leaf;
}

// Havok tests membership on individual leaves, not a container wrapped
// around an existing shared mesh. A shape reused at a different offset
// cannot change filters while its previous physical owner remains live.
const pairs = new WeakMap<Leaf, Pair>();
const issued = new WeakSet<Leaf>();

/** @param scene - One private static V2 scene. @param scope - Lifetime and
 * placement authority of this group. @param owner - Actual physical ID.
 * @param cook - Two synchronous cooks of the same exact indexed triangles.
 * @returns First leaf. The second is private, keyed by its original sibling. */
export function cookPair<T extends Leaf>(
  scene: Scene,
  scope: object,
  owner: DurableId,
  cook: () => T,
) {
  const physics = scene.getPhysicsEngine();
  if (!(physics instanceof PhysicsEngine) || !scene.useRightHandedSystem || scene.isDisposed)
    throw Error("Missing bank scene");
  const first = cook();
  // A bad allocator returning an earlier leaf must not let rollback
  // dispose an existing bank, even if it returns it only on call two.
  if (issued.has(first)) throw Error("Reissued native leaf");
  let second: Leaf | undefined;
  try {
    const next = cook();
    if (issued.has(next)) throw Error("Reissued native leaf");
    second = next;
    if (first === second || !first.live || !second.live) throw Error("Missing independent leaf");
    first.filterMembershipMask = 1;
    second.filterMembershipMask = 2;
    const pair = { scene, physics, scope, owner, second };
    if (!masks(first, pair)) throw Error("Backend ignored native membership");
    pairs.set(first, pair);
    issued.add(first);
    issued.add(second);
    return first;
  } catch (error) {
    if (second && second !== first) second.dispose();
    first.dispose();
    throw error;
  }
}

function masks(first: Leaf, pair: Pair) {
  const { second } = pair;
  return (
    first.live &&
    second.live &&
    first.filterMembershipMask === 1 &&
    second.filterMembershipMask === 2 &&
    first.filterCollideMask === -1 &&
    second.filterCollideMask === -1
  );
}

/** @param shape - Original cook or ordinary single shape. Dispose only
 * after every host body has released both of its bound placements. */
export function releasePair(shape: Leaf) {
  const pair = pairs.get(shape);
  if (pair) {
    pairs.delete(shape);
    if (pair.second.live) pair.second.dispose();
  }
  if (shape.live) shape.dispose();
}

interface Assignment {
  readonly shape: Leaf;
  readonly owner: DurableId;
  readonly x: number;
  readonly z: number;
}

interface Bound {
  readonly scope: object;
  readonly owners: Owners;
  readonly count: number;
  valid(selected: boolean): boolean;
}
const hosts = new WeakMap<Scene, Map<Bank, Bound>>();
const channels = new WeakMap<Owners, Bank>();

/** @param scene - Actual destination. @param owners - Host attribution
 * receipt, NEVER the actor-supplied stamp. @returns Unfiltered for an
 * ordinary scene, 0 for a stale, foreign or cloned bank receipt. */
export function staticChannel(scene: Scene, owners: Owners): Bank | 0 | undefined {
  const host = hosts.get(scene),
    key = channels.get(owners);
  if (!host && !key) return;
  if (!host || !key || host.get(key)?.owners !== owners) return 0;
  let count = 0;
  for (const entry of host.values()) {
    if (!entry.valid(entry.owners === owners)) return 0;
    count += entry.count;
  }
  const physics = scene.getPhysicsEngine();
  if (!(physics instanceof PhysicsEngine)) return 0;
  const actual = physics.getBodies();
  // Cardinality alone cannot exclude a foreign replacement. Both banks
  // are private to this scene, and every registered body has one owner.
  const first = host.get(1)?.owners,
    second = host.get(2)?.owners;
  return actual.length === count &&
    actual.every((b) => first?.get(b) !== undefined || second?.get(b) !== undefined)
    ? key
    : 0;
}

/** @param scene - Contact scene. @param physics - Actual V2 owner.
 * @param bodies - Newly bound rows only. @param expected - Independent
 * page-to-view translations. An AABB reads the JS transform, not the
 * backend's installed pose. Read into a disposable, unparented scratch
 * node, never back into the old or new body's own transform. */
function verifyPoses(
  scene: Scene,
  physics: PhysicsEngine,
  bodies: readonly PhysicsBody[],
  expected: readonly { readonly x: number; readonly z: number }[],
) {
  const plugin = physics.getPhysicsPlugin();
  const scratch = new TransformNode("inspect native placement", scene);
  const orientation = Quaternion.Identity();
  try {
    scratch.rotationQuaternion = orientation;
    for (const [i, body] of bodies.entries()) {
      // Some backend failures log and return without writing. Neither a
      // previous sample nor identity defaults can then satisfy this read.
      scratch.position.set(NaN, NaN, NaN);
      orientation.set(NaN, NaN, NaN, NaN);
      plugin.syncTransform(body, scratch);
      const at = scratch.position,
        target = expected[i];
      if (
        !target ||
        at.x !== target.x ||
        at.y !== 0 ||
        at.z !== target.z ||
        orientation.x !== 0 ||
        orientation.y !== 0 ||
        orientation.z !== 0 ||
        Math.abs(orientation.w) !== 1
      )
        throw Error("Unverified native placement");
    }
  } finally {
    scratch.dispose();
  }
}

/** A body can leave Babylon's list before the backend releases it.
 * The calling owner must retain every affected page until scene teardown.
 * No count, coincident ray hit or new registration discharges that debt. */
export class BankRetirementFault extends Error {}

/** @param scene - Shared private native scene. @param scope - Issuing
 * application lease. @param channel - First or second isolated bank.
 * @param rows - Complete placements, verified by the application before
 * entry. @param current - Indivisible source and window lifetime fence.
 * @returns Scoped physical ownership only. No actor or coverage
 * certificate is published. A failure removes only the provisional bank. */
export function mountStaticBank(
  scene: Scene,
  scope: object,
  channel: Bank,
  rows: readonly Assignment[],
  current: () => boolean,
) {
  const physics = scene.getPhysicsEngine();
  const host = hosts.get(scene) ?? new Map<Bank, Bound>();
  if (
    !current() ||
    !(physics instanceof PhysicsEngine) ||
    !scene.useRightHandedSystem ||
    scene.isDisposed ||
    ![1, 2].includes(channel) ||
    host.has(channel) ||
    !rows.length
  )
    throw Error("Unavailable native bank");
  const prior = host.get(channel === 1 ? 2 : 1);
  if (
    prior
      ? prior.scope !== scope || !staticChannel(scene, prior.owners)
      : physics.getBodies().length !== 0
  )
    throw Error("Foreign native bodies");

  // Resolve every row before making the first transform or native body.
  const seen = new Set<DurableId>();
  const ready = rows.map(({ shape, owner, x, z }) => {
    const pair = pairs.get(shape);
    if (
      !pair ||
      pair.scene !== scene ||
      pair.physics !== physics ||
      pair.scope !== scope ||
      pair.owner !== owner ||
      seen.has(owner) ||
      !masks(shape, pair) ||
      !Number.isFinite(x) ||
      !Number.isFinite(z)
    )
      throw Error("Invalid native pair");
    seen.add(owner);
    return { owner, x, z, shape: channel === 1 ? shape : pair.second };
  });
  const nodes: TransformNode[] = [];
  const map = new Map<PhysicsBody, DurableId>();
  const bodies: PhysicsBody[] = [];
  const owners = Object.freeze({ get: (b: PhysicsBody) => map.get(b) });
  let retired = false;
  // Keep the provisional bank mechanically enumerable from the very
  // first registration. A re-entrant read from the prior view may meet a
  // strict prefix of known, differently masked bodies. It must not meet a
  // count-only exemption through which an unrelated shape can slip.
  const valid = (selected: boolean) =>
    (!selected || (!retired && bodies.length === ready.length && current())) &&
    scene.useRightHandedSystem &&
    !scene.isDisposed &&
    scene.getPhysicsEngine() === physics &&
    bodies.every((body, i) => {
      const leaf = ready[i]?.shape;
      return (
        !!leaf &&
        leaf.live &&
        !body.isDisposed &&
        body.shape === leaf &&
        leaf.filterMembershipMask === channel &&
        leaf.filterCollideMask === -1
      );
    });
  const dispose = () => {
    if (retired) return;
    retired = true;
    // Babylon removes each body from the host list before notifying
    // the plugin. Mirror that order for still-live reads of the other bank.
    while (bodies.length) {
      const body = bodies.pop();
      if (body) {
        map.delete(body);
        body.dispose();
      }
    }
    if (host.get(channel)?.owners === owners) host.delete(channel);
    if (!host.size) hosts.delete(scene);
    for (const node of nodes) node.dispose();
  };
  try {
    host.set(channel, {
      owners,
      scope,
      valid,
      get count() {
        return bodies.length;
      },
    });
    hosts.set(scene, host);
    for (const { owner, x, z, shape } of ready) {
      const node = new TransformNode("banked static", scene);
      nodes.push(node);
      node.position.set(x, 0, z);
      node.computeWorldMatrix(true);
      const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
      bodies.push(body);
      map.set(body, owner);
      body.shape = shape;
    }
    const count = bodies.length;
    channels.set(owners, channel);
    const alive = () => staticChannel(scene, owners) === channel;
    if (!alive()) throw Error("Lost bank assignment");
    verifyPoses(scene, physics, bodies, ready);
    if (!alive()) throw Error("Retired native placement");
    return Object.freeze({ owners, count, current: alive, dispose });
  } catch (error) {
    try {
      dispose();
    } catch (cause) {
      throw new BankRetirementFault("Uncertain provisional bank retirement", { cause });
    }
    throw error;
  }
}
