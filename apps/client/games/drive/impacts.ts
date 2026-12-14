import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { WindowLease } from "../../generation/residency";
import type { Instance } from "@scenurgy/generation-pack";
import type { DriveImpact } from "./physics-contract";

interface Fall {
  axis: Vector3;
  /** Lift of the base as its leading edge takes the load. */
  lip: number;
  bottom: number;
  progress: number;
  duration: number;
}
interface Member {
  mesh: Mesh;
  slot: number;
  local: Matrix;
}
interface Active {
  stock: Instance;
  fall: Fall;
  parts: Member[];
}

/** Gameplay knockdowns are occurrence-space edits. Keep neither packet nor
 * scene references for a retired page. A new visit to the same address
 * reapplies the pose; an entirely new game has an empty ledger. */
export class Knockdowns {
  private readonly fallen = new Map<string, Fall>();
  private readonly live = new Map<string, Active>();
  private readonly mutable = new WeakSet<Mesh>();
  private readonly spin = Quaternion.Identity();
  private readonly bind = Quaternion.Identity();
  private readonly rotation = Quaternion.Identity();
  private readonly point = Vector3.Zero();
  private readonly unit = Vector3.One();
  constructor(
    private window: WindowLease,
    private readonly invalidateShadow: () => void,
  ) {}

  /** @param id - Collision-authorized occurrence. @param fall - Session pose.
   * @param measure - Only at impact, not on each commit. */
  private bindOccurrence(id: string, fall: Fall, measure: boolean) {
    let stock: Instance | undefined;
    const parts: Member[] = [];
    for (const [part, mesh] of this.window.templates) {
      const batch = this.window.binding.get(mesh);
      if (!batch) continue;
      const slot = batch.instances.findIndex((i) => i.id === id);
      const item = batch.instances[slot];
      if (!item) continue;
      stock = item;
      if (batch.instances.length > 1 && !this.mutable.has(mesh)) {
        // Residency deliberately uses static buffers for scenery. Upgrade
        // this one affected batch once and retain all neighbours' matrices.
        const values = mesh.thinInstanceGetWorldMatrices();
        const data = new Float32Array(values.length * 16);
        for (const [i, m] of values.entries()) m.copyToArray(data, i * 16);
        mesh.thinInstanceSetBuffer("matrix", data, 16, false);
        this.mutable.add(mesh);
      }
      parts.push({
        mesh,
        slot: batch.instances.length === 1 ? -1 : slot,
        local: Matrix.Identity(),
      });
      if (measure) {
        const { positions } = part,
          c = Math.cos(item.yaw),
          s = Math.sin(item.yaw);
        for (let j = 0; j < positions.length; j += 3) {
          const x = positions[j] ?? 0,
            y = positions[j + 1] ?? 0,
            z = positions[j + 2] ?? 0;
          fall.lip = Math.max(
            fall.lip,
            fall.axis.x * (c * z - s * x) - fall.axis.z * (c * x + s * z),
          );
          fall.bottom = Math.min(fall.bottom, y);
        }
      }
    }
    if (!stock || !parts.length) return;
    const active = { stock, fall, parts };
    this.apply(active);
    if (fall.progress < 1) this.live.set(id, active);
  }

  /** @param hit - The contact solver alone decides if a prop breaks. */
  hit(hit: DriveImpact) {
    if (!hit.broken || this.fallen.has(hit.id) || this.fallen.size >= 256) return;
    const normal = Math.hypot(hit.nx, hit.nz);
    if (!(normal > 0)) return;
    const fall = {
      axis: new Vector3(-hit.nz / normal, 0, hit.nx / normal),
      bottom: Infinity,
      lip: 0,
      progress: 0,
      duration: Math.max(0.32, 0.84 - 0.016 * hit.speed),
    };
    this.fallen.set(hit.id, fall);
    this.bindOccurrence(hit.id, fall, true);
    if (!Number.isFinite(fall.bottom)) fall.bottom = 0;
  }
  /** @param next - Newly visible window. Never touch a speculative mesh. */
  commit(next: WindowLease) {
    this.window = next;
    this.live.clear();
    if (!this.fallen.size) return;
    const visible = new Set<string>();
    for (const batch of next.binding.values())
      for (const stock of batch.instances) {
        const fall = this.fallen.get(stock.id);
        if (!fall || visible.has(stock.id)) continue;
        visible.add(stock.id);
        this.bindOccurrence(stock.id, fall, false);
      }
  }
  /** @param active - Every finish of one occurrence shares one rigid tilt. */
  private apply({ fall, stock, parts }: Active) {
    const angle = Math.PI * 0.5 * fall.progress * (0.35 + 0.65 * fall.progress);
    Quaternion.RotationAxisToRef(fall.axis, angle, this.spin);
    Quaternion.RotationYawPitchRollToRef(stock.yaw, 0, 0, this.bind);
    this.spin.multiplyToRef(this.bind, this.rotation);
    const [ox, oz] = this.window.origin;
    const sine = Math.sin(angle),
      heel = fall.bottom * sine;
    const x = stock.at.x - ox + heel * fall.axis.z,
      z = stock.at.z - oz - heel * fall.axis.x;
    const y = stock.at.y + fall.bottom * (1 - Math.cos(angle)) + sine * fall.lip;
    for (const { mesh, slot, local } of parts) {
      if (slot < 0) {
        mesh.position.set(x, y, z);
        mesh.rotationQuaternion ??= Quaternion.Identity();
        mesh.rotationQuaternion.copyFrom(this.rotation);
        mesh.freezeWorldMatrix();
      } else {
        // Retained batches already have a rebase in mesh.position.
        this.point.set(x - mesh.position.x, y - mesh.position.y, z - mesh.position.z);
        Matrix.ComposeToRef(this.unit, this.rotation, this.point, local);
        mesh.thinInstanceSetMatrixAt(slot, local);
      }
    }
  }
  /** @param dt - Simulation time, excluding tab suspension and loading holds. */
  tick(dt: number) {
    for (const [id, item] of this.live) {
      const { fall } = item;
      fall.progress = Math.min(1, fall.progress + dt / fall.duration);
      this.apply(item);
      if (fall.progress === 1) {
        this.live.delete(id);
        // A compact street prop must not turn every city shadow dynamic.
        this.invalidateShadow();
      }
    }
  }
  get count() {
    return this.fallen.size;
  }
}
