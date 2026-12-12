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
  valid(): boolean;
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
    if (!entry.valid()) return 0;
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
  const dispose = () => {
    if (retired) return;
    retired = true;
    if (host.get(channel)?.owners === owners) host.delete(channel);
    if (!host.size) hosts.delete(scene);
    for (const body of bodies) body.dispose();
    for (const node of nodes) node.dispose();
    map.clear();
  };
  try {
    for (const { owner, x, z, shape } of ready) {
      const node = new TransformNode("banked static", scene);
      nodes.push(node);
      node.position.set(x, 0, z);
      node.computeWorldMatrix(true);
      const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
      bodies.push(body);
      body.shape = shape;
      map.set(body, owner);
    }
    const count = bodies.length;
    const valid = () =>
      !retired &&
      current() &&
      scene.useRightHandedSystem &&
      !scene.isDisposed &&
      scene.getPhysicsEngine() === physics &&
      bodies.every((b, i) => {
        const s = ready[i]?.shape;
        return (
          !!s &&
          s.live &&
          !b.isDisposed &&
          b.shape === s &&
          s.filterMembershipMask === channel &&
          s.filterCollideMask === -1
        );
      });
    host.set(channel, { owners, scope, count, valid });
    hosts.set(scene, host);
    channels.set(owners, channel);
    const alive = () => staticChannel(scene, owners) === channel;
    if (!alive()) throw Error("Lost bank assignment");
    return Object.freeze({ owners, count, current: alive, dispose });
  } catch (error) {
    dispose();
    throw error;
  }
}
