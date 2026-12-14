import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Scene } from "@babylonjs/core/scene";
import { validateAssetBounds } from "@scenurgy/asset-sdk";
import type { AssetBounds } from "@scenurgy/asset-sdk";
import { ContractFault, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { PhysicalStamp, SolidRayDomain } from "../physical-ray";
import { captureContacts, staticContactLimits, verifyCapturedContact } from "./source";
import type { StaticContactPayload, StaticContactPin } from "./source";
export { retainedStaticContactPin } from "./source";
export type { StaticContactPayload, StaticContactPin } from "./source";

/** The host must account for EVERY solid affecting this convex measured volume. An AABB of
 * imported meshes, camera frustum or chunk extrema is not a statement that missing space is clear. */
/** A companion owns already validated movers, never anonymous bodies or static fallbacks. */
export interface AttachedContacts {
  readonly bodies: number;
  readonly owners: SolidRayDomain["owners"];
  intact(): boolean;
  dispose(): void;
}

export interface StaticContactGrant extends PhysicalStamp {
  readonly covered: AssetBounds;
  readonly pins: readonly StaticContactPin[];
}

/** The query service never owns its scene/engine. Retire a controller before retiring this lease. */
export type StaticContactActivation =
  | { readonly kind: "Stale" }
  | {
      readonly kind: "Activated";
      readonly bodies: number;
      readonly triangles: number;
      /** Query the live placement/ownership fence. A revoked or disposed lease never describes space as covered again. */
      readonly current: () => SolidRayDomain;
      /** Release body, shape and root; never dispose caller-owned engine, camera or rendering meshes. */
      dispose(): void;
    };

const freezePoint = (v: Vec3): Vec3 => Object.freeze([v[0], v[1], v[2]]);
const safeCounter = (v: number) => Number.isSafeInteger(v) && v >= 0;

/** Activate exact indexed collision, in an otherwise empty right-handed Havok V2 physics scene.
 * @param scene - An enabled scene, owned by the caller. All data are already in frame metres.
 * @param grant - Trusted independent stamp, full static membership/coverage, and exact per-owner content addresses.
 * @param candidates - Potentially stale or mutable arrays. All are copied synchronously before hashing awaits.
 * @param latest - Independent live host stamp; advance epoch whenever membership, coverage or pin authority changes.
 * @param options - Cancellation fence and optional one-shot aggregate OTel activation observation.
 * @returns A complete domain only after every shape and owner was installed; stale/invalid work leaks no handles. */
export async function activateStaticContacts(
  scene: Scene,
  grant: StaticContactGrant,
  candidates: readonly StaticContactPayload[],
  latest: () => PhysicalStamp | undefined,
  options: {
    readonly signal?: AbortSignal;
    readonly attach?: () => AttachedContacts;
    readonly observation?: Pick<OperationObservation, "finish">;
  } = {},
): Promise<StaticContactActivation> {
  const { signal, observation } = options;
  const roots: TransformNode[] = [],
    shapes: PhysicsShapeMesh[] = [],
    bodies: PhysicsBody[] = [];
  const owners = new Map<PhysicsBody, DurableId>();
  // Export a lookup capability only; a JS consumer cannot cast it back to Map to rewrite attribution.
  const attribution = Object.freeze({
    get: (body: PhysicsBody): DurableId | undefined =>
      released || revoked ? undefined : (owners.get(body) ?? attached?.owners.get(body)),
  });
  let attached: AttachedContacts | undefined;
  let released = false,
    revoked = false,
    triangles = 0,
    status: "ok" | "error" | "cancelled" = "error",
    reason = "InvalidAsset";
  function dispose(): void {
    if (released) return;
    released = true;
    attached?.dispose();
    for (const b of bodies) b.dispose();
    for (const s of shapes) s.dispose();
    for (const r of roots) r.dispose();
    owners.clear();
    roots.length = shapes.length = bodies.length = 0;
  }
  try {
    signal?.throwIfAborted();
    const frame = parseDurableId(grant.frame, "/physics/static/frame"),
      epoch = grant.epoch,
      tick = grant.tick;
    if (!safeCounter(epoch) || !safeCounter(tick))
      throw new RangeError("Invalid native contact stamp");
    validateAssetBounds(grant.covered, "/physics/static/coverage");
    const covered = Object.freeze({
      min: freezePoint(grant.covered.min),
      max: freezePoint(grant.covered.max),
    });
    if (
      ![0, 1, 2].every((i) => Number(covered.min[i]) < Number(covered.max[i])) ||
      [...covered.min, ...covered.max].some((v) => Math.abs(v) > staticContactLimits.absoluteMetres)
    )
      throw new RangeError("Invalid native coverage dimensions");
    const engine = scene.getPhysicsEngine();
    if (
      scene.isDisposed ||
      !scene.useRightHandedSystem ||
      !(engine instanceof PhysicsEngine) ||
      !(engine.getPhysicsPlugin() instanceof HavokPlugin)
    )
      throw new ContractFault(
        "UnsupportedOperation",
        "/physics/static/backend",
        "An active right-handed Havok V2 scene is required",
      );
    const plugin = engine.getPhysicsPlugin();
    function backendLive(): boolean {
      return (
        !scene.isDisposed &&
        scene.useRightHandedSystem &&
        scene.getPhysicsEngine() === engine &&
        engine?.getPhysicsPlugin() === plugin
      );
    }
    function stamped(s: PhysicalStamp | undefined): boolean {
      return (
        s !== undefined &&
        s.frame === frame &&
        s.epoch === epoch &&
        safeCounter(s.tick) &&
        s.tick >= tick
      );
    }
    function stale(): { kind: "Stale" } {
      dispose();
      status = "cancelled";
      reason = "Stale";
      return { kind: "Stale" };
    }
    if (!stamped(latest())) return stale();
    if (engine.getBodies().length)
      throw new ContractFault(
        "UnsupportedOperation",
        "/physics/static/scene",
        "Contact lease requires exclusive native solid membership",
      );
    const sources = captureContacts(frame, grant.pins, candidates);
    await Promise.all(sources.map(verifyCapturedContact));
    signal?.throwIfAborted();
    if (!stamped(latest()) || !backendLive() || engine.getBodies().length) return stale();
    for (const s of sources) {
      // Feed Babylon only the witnessed mechanical topology. It copies into Havok during this
      // call; the scratch source carries no camera, render LOD or additional world transform.
      const root = new TransformNode("static-contact-root", scene);
      roots.push(root);
      const scratch = new Mesh("static-contact-source", scene);
      let shape: PhysicsShapeMesh;
      try {
        scratch.isVisible = false;
        scratch.setEnabled(false);
        scratch.setVerticesData(VertexBuffer.PositionKind, s.positions, false, 3);
        scratch.setIndices(s.indices);
        scratch.computeWorldMatrix(true);
        shape = new PhysicsShapeMesh(scratch, scene);
        shapes.push(shape);
      } finally {
        scratch.dispose();
      }
      const body = new PhysicsBody(root, PhysicsMotionType.STATIC, false, scene);
      bodies.push(body);
      body.shape = shape;
      owners.set(body, s.owner);
      triangles += s.indices.length / 3;
    }
    attached = options.attach?.();
    // Do not lend a certificate to unowned bodies, even if the requested ray would miss them.
    // This is a bounded identity check (<=16); stamp changes or unexpected membership latch revocation.
    function intact(): boolean {
      if (!(engine instanceof PhysicsEngine) || !backendLive()) return false;
      const all = engine.getBodies();
      return (
        (!attached || attached.intact()) &&
        all.length === owners.size + (attached?.bodies ?? 0) &&
        all.every((b) => owners.has(b) !== (attached?.owners.get(b) !== undefined)) &&
        bodies.every((b, i) => !b.isDisposed && b.shape === shapes[i])
      );
    }
    signal?.throwIfAborted();
    if (!stamped(latest()) || !intact()) return stale();
    status = "ok";
    reason = "Activated";
    let lastTick = tick;
    return {
      kind: "Activated",
      bodies: bodies.length + (attached?.bodies ?? 0),
      triangles,
      current() {
        if (!released && !revoked) {
          const s = latest();
          if (signal?.aborted || !s || !stamped(s) || s.tick < lastTick || !intact())
            revoked = true;
          else lastTick = s.tick;
        }
        return {
          frame,
          epoch,
          tick: lastTick,
          covered: released || revoked ? undefined : covered,
          owners: attribution,
        };
      },
      dispose,
    };
  } catch (error) {
    dispose();
    if (signal?.aborted) {
      status = "cancelled";
      reason = "Cancelled";
    } else if (error instanceof ContractFault) reason = error.code;
    throw error;
  } finally {
    try {
      observation?.finish(status, reason, {
        "physics.contact.bodies": bodies.length,
        "physics.contact.triangles": triangles,
      });
    } catch {
      /* Diagnostic exporters never affect coverage or physics. */
    }
  }
}
