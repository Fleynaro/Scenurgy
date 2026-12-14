import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Scene } from "@babylonjs/core/scene";
import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { sitePedestrian, type SiteGeometry, type SitePlan } from "@scenurgy/settlement-pack";
import { createGroundedTraversal } from "../../physics/traversal";
import type { GroundedTraversal, StairFlight } from "../../physics/traversal";
import type { SolidRayDomain } from "../../physics/physical-ray";
import {
  sameSurvey,
  stepBodies,
  type SiteContactSource,
  type SiteSurfaces,
} from "./physical-surfaces";

export const siteWalker = Object.freeze({
  radius: sitePedestrian.radius,
  height: sitePedestrian.height,
  stepMetres: sitePedestrian.stepMetres,
  maxGrade: sitePedestrian.maxGrade,
  skinMetres: sitePedestrian.skinMetres,
  groundSearchMetres: 0.43,
  endpointError: 1e-5,
});
export interface SiteGround {
  readonly controller: GroundedTraversal;
  /** @returns Current local physics stamp and certified survey coverage. */ current(): SolidRayDomain;
  /** Advance one input tick. */ advance(): void;
  /** Dispose every owned native solid and the query capsule, leaving the caller's scene intact. */ dispose(): void;
}

const surveyGround = new WeakMap<
  SiteGround,
  { plan: SitePlan; surfaces: SiteSurfaces; bytes: number }
>();
/** @param lease - Exact installed local ground.
 * @returns Original input cost captured at cook time. Not an approval to
 * reuse the lease, nor a live measurement from now-mutable typed arrays. */
export function surveyContactBytes(lease: SiteGround) {
  return surveyGround.get(lease)?.bytes;
}

/** @param lease - Live, local controller. @param plan - Exact retained layout.
 * @param geometry - Same near-detail packet used for signed contacts.
 * @returns Whether this lease, not a clone of the same road, can transfer. */
export function belongsToSurvey(
  lease: SiteGround,
  plan: SitePlan,
  geometry: SiteGeometry,
): boolean {
  const proof = surveyGround.get(lease);
  return (
    proof?.plan === plan && sameSurvey(proof.surfaces, plan, geometry) && !!lease.current().covered
  );
}

/** Activate the complete recipe's explicitly solid faces. This is a runtime realization of a
 * local procedural recipe, with its own preview frame and lifecycle. The indexed model fills
 * no visual or physical opening with a convex proxy. No durable physical fact is published.
 * @param scene - Dedicated, live, right-handed Havok V2 scene.
 * @param plan - Complete closed, already committed local survey translated to its display origin.
 * @param surfaces - Pack-declared contact buffers read from the exact reference geometry.
 * @param signal - Owner lifetime. @param pause - Optional cooperative yield between native shapes.
 * @returns A single native controller lease or undefined for an unavailable backend. */
export async function installSiteGround(
  scene: Scene,
  plan: SitePlan,
  surfaces: SiteSurfaces,
  signal: AbortSignal,
  pause?: () => Promise<void>,
): Promise<SiteGround | undefined> {
  const physics = scene.getPhysicsEngine();
  if (
    !(physics instanceof PhysicsEngine) ||
    !scene.useRightHandedSystem ||
    physics.getPluginVersion() !== 2 ||
    physics.getBodies().length
  )
    return;
  const roots: TransformNode[] = [],
    bodies: PhysicsBody[] = [],
    shapes: PhysicsShapeMesh[] = [],
    owners = new Map<PhysicsBody, DurableId>();
  const frame = parseDurableId("site:inspection", ""),
    half = (plan.size * plan.cellSize) / 2;
  // Match the host's entire bounded survey translated from its minimum-corner frame to the
  // viewport origin. Empty sky and dry land outside the survey are never assumed walkable.
  const covered = { min: [-half, -64, -half] as Vec3, max: [half, 256, half] as Vec3 };
  let tick = 0,
    retired = false,
    revoked = false,
    controller: GroundedTraversal | undefined;
  const attribution = Object.freeze({
    get: (body: PhysicsBody) => (revoked || retired ? undefined : owners.get(body)),
  });
  const current = (): SolidRayDomain => {
    if (retired || signal.aborted || scene.isDisposed || scene.getPhysicsEngine() !== physics)
      revoked = true;
    if (!revoked) {
      const native = physics.getBodies();
      revoked =
        native.length !== bodies.length ||
        native.some((b) => !owners.has(b)) ||
        bodies.some((b, i) => b.isDisposed || b.shape !== shapes[i]);
    }
    return { frame, epoch: 1, tick, owners: attribution, covered: revoked ? undefined : covered };
  };
  const dispose = () => {
    if (retired) return;
    retired = true;
    signal.removeEventListener("abort", dispose);
    controller?.dispose();
    for (const body of bodies) body.dispose();
    for (const shape of shapes) shape.dispose();
    for (const node of roots) node.dispose();
    owners.clear();
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    // Separate mechanical subgroups remain under the same semantic
    // building. Their ids are local to this bounded lease, never World ids.
    const assigned = new Map<SiteContactSource, DurableId>();
    const datums = new Map<SiteContactSource, number>();
    const flights: StairFlight[] = [];
    for (const { proof, source, lower } of stepBodies(surfaces, plan) ?? []) {
      datums.set(source, proof.first[1]);
      if (lower) continue;
      const { owner, ...measured } = proof;
      const stair = parseDurableId("flight:f" + String(flights.length), "");
      assigned.set(source, stair);
      flights.push({ ...measured, frame, stair, lower: parseDurableId("site:" + owner, "") });
    }
    let bytes = 0;
    for (const p of surfaces.contacts) {
      signal.throwIfAborted();
      if (scene.isDisposed || scene.getPhysicsEngine() !== physics) {
        dispose();
        return;
      }
      const root = new TransformNode("site contact owner", scene);
      roots.push(root);
      bytes += p.positions.byteLength + p.indices.byteLength;
      // Fixed local datum for the two flight bodies. This rigid coordinate
      // transform preserves the actual world-space triangles while avoiding
      // a submillimetre loss in the native cooker's quantized local vertices.
      const datum = datums.get(p);
      let source = p;
      if (datum !== undefined) {
        root.position.y = datum;
        const positions = p.positions.slice();
        for (let i = 1; i < positions.length; i += 3) positions[i] = Number(positions[i]) - datum;
        source = { ...p, positions };
      }
      const shape = bakeSiteShape(scene, source);
      shapes.push(shape);
      const body = new PhysicsBody(root, PhysicsMotionType.STATIC, false, scene);
      bodies.push(body);
      body.shape = shape;
      owners.set(
        body,
        assigned.get(p) ?? parseDurableId(p.owner === null ? "survey:land" : "site:" + p.owner, ""),
      );
      if (pause && bodies.length % 4 === 0) await pause();
    }
    signal.throwIfAborted();
    if (!current().covered) {
      dispose();
      return;
    }
    controller = createGroundedTraversal(scene, current, siteWalker, undefined, flights);
    const lease: SiteGround = {
      controller,
      current,
      advance() {
        tick++;
      },
      dispose,
    };
    surveyGround.set(lease, { plan, surfaces, bytes });
    return Object.freeze(lease);
  } catch (error) {
    dispose();
    throw error;
  }
}

/** @param plan - Immutable survey and admitted front stations. @param ground - Current native lease.
 * @returns First native-admitted standing pose and yaw toward the associated stock or centre.
 * A road label only nominates a trial and never certifies support. */
export function enterSiteGround(plan: SitePlan, ground: SiteGround) {
  const n = plan.size,
    half = n / 2,
    dx = [0, 1, 0, -1],
    dz = [1, 0, -1, 0],
    suggested = new Map<number, number>();
  const add = (x: number, z: number, yaw: number) => {
    if (x < 0 || z < 0 || x >= n || z >= n) return;
    const i = z * n + x;
    if (!suggested.has(i)) suggested.set(i, yaw);
  };
  for (const p of plan.placed)
    if (p.entrance) {
      const x = dx[p.turn] ?? 0,
        z = dz[p.turn] ?? 0,
        out = (p.depth + 1) / 2;
      add(p.at[0] + x * out, p.at[1] + z * out, Math.atan2(-z, -x));
    }
  // A flat meadow or a road-only site still has valid spawn alternatives. Try near the centre
  // first, and never treat a rejected nomination as clearance for a camera teleport.
  [...plan.tiles.keys()]
    .sort((a, b) => {
      const rank = (i: number) =>
        Math.hypot((i % n) + 0.5 - half, Math.floor(i / n) + 0.5 - half) -
        (plan.tiles[i]?.road ? n : 0);
      return rank(a) - rank(b) || a - b;
    })
    .forEach((i) => {
      add(
        i % n,
        Math.floor(i / n),
        Math.atan2(half - Math.floor(i / n) - 0.5, half - (i % n) - 0.5),
      );
    });
  let checks = 0;
  for (const [i, yaw] of suggested) {
    const t = plan.tiles[i];
    if (!t || t.excluded || (t.water && !t.bridge)) continue;
    if (++checks > 192) break;
    const centre: Vec3 = [
      ((i % n) + 0.5 - half) * plan.cellSize,
      t.y + siteWalker.height / 2 + siteWalker.skinMetres + 0.31,
      (Math.floor(i / n) + 0.5 - half) * plan.cellSize,
    ];
    const result = ground.controller.reset(ground.current(), centre);
    if (result.kind === "Placed") return { pose: result.pose, yaw };
  }
  return undefined;
}

// PhysicsShapeMesh does not expose its internal disposal flag. Track the
// public operation here, including disposal initiated by an embedding host.
// A parked, unbound shape must not be rebound after the native handle dies.
class SiteShape extends PhysicsShapeMesh {
  private retired = false;
  get live(): boolean {
    return !this.retired;
  }
  override dispose(): void {
    this.retired = true;
    super.dispose();
  }
}
/** @param scene - Right-handed Havok V2 owner. @param p - Checked solid face stream.
 * @returns An unbound reusable static contact shape. The transient Babylon upload
 * survives no longer than the synchronous native copy, including constructor failures. */
export function bakeSiteShape(
  scene: Scene,
  p: SiteContactSource,
): PhysicsShapeMesh & { readonly live: boolean } {
  const scratch = new Mesh("site contact upload", scene);
  try {
    scratch.isVisible = false;
    scratch.isPickable = false;
    scratch.setEnabled(false);
    scratch.setVerticesData(VertexBuffer.PositionKind, p.positions, false, 3);
    scratch.setIndices(p.indices);
    scratch.computeWorldMatrix(true);
    return new SiteShape(scratch, scene);
  } finally {
    scratch.dispose();
  }
}
