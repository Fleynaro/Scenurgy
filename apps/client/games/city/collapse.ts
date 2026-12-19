import type { BuildingDelta } from "@scenurgy/asset-runtime";
import type { Instance } from "@scenurgy/generation-pack";
import type { Vec2 } from "@scenurgy/contracts";
import type { DriveGround } from "../drive/contact";

/** One moving box in global metres. Spins are radians per second. */
interface Block {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
  pitch: number;
  w: number;
  h: number;
  d: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  /** A long detached upright pivots after first ground contact. */
  tipping: boolean;
  /** The foot is now in contact, so gravity produces a torque. */
  seated: boolean;
  floor: number;
  delay: number;
  age: number;
}

/** @param ground - Committed collision snapshot.
 * @returns A reusable 48-body presentation ring. Unseen bodies expire in
 * simulated time, independent of GPU cadence. No engine bodies or contacts
 * are created for transitory rubble. */
export function fallingStock(ground: DriveGround) {
  const pool: Block[] = [];
  let cursor = 0;
  return {
    /** @param target - Struck placement. @param delta - Worker-clipped members.
     * @returns Nothing. Highest levels release last, so a failed bay folds
     * downwards instead of behaving like a rigid translated building. */
    admit(target: Instance, delta: BuildingDelta) {
      const { span } = delta;
      if (!span) return;
      const c = Math.cos(target.yaw),
        s = Math.sin(target.yaw);
      const cx = target.at.x + span.x * c + span.z * s,
        cz = target.at.z + span.z * c - span.x * s;
      const base = target.at.y + span.yMin;
      for (const [i, piece] of delta.debris.entries()) {
        const x = target.at.x + piece.x * c + piece.z * s,
          z = target.at.z + piece.z * c - piece.x * s;
        const y = target.at.y + (piece.yMin + piece.yMax) / 2;
        const h = piece.yMax - piece.yMin,
          w = 2 * piece.halfWidth,
          d = 2 * piece.halfLength;
        const support = ground.sample(x, z, base - 0.3)?.y ?? target.at.y;
        const floor = Math.min(y - h / 2, support);
        const turn = i % 2 ? 1 : -1;
        const tipping = !!span.upright && h > 2 * Math.max(w, d);
        const spin = tipping
          ? turn * 0.52
          : (turn * (0.48 + (i % 7) * 0.13)) / Math.sqrt(Math.max(w, h, d, 1));
        pool[cursor++ % 48] = {
          x,
          y,
          z,
          yaw: target.yaw + piece.yaw,
          roll: 0,
          pitch: 0,
          w,
          h,
          d,
          vx: (x - cx) * 0.29,
          vy: 0,
          vz: (z - cz) * 0.37,
          spin,
          tipping,
          seated: false,
          floor,
          age: 0,
          delay: Math.min(0.85, Math.max(0, y - base) * 0.043),
        };
      }
    },
    /** @param dt - Fixed-clock seconds. @returns Nothing. The vertical support
     * radius is the Y projection of a rotated rectangular prism. Damp angular
     * speed and bounce energy on contact, keeping even the longest slabs above grade.
     * @returns Number of upright members reaching the ground horizontally on this step. */
    step(dt: number) {
      let landed = 0;
      for (const b of pool) {
        if (b.age >= 7) continue;
        b.age += dt;
        if (b.age < b.delay) continue;
        if (b.tipping && b.seated) {
          // A uniform rod about one end has I=mL^2/3. Its weight acts
          // at L/2. Keep the centre on the arc about the stationary foot
          // and stop at horizontal, instead of damping it upright forever.
          b.spin += (1.5 * 9.81 * Math.sin(b.pitch) * dt) / b.h;
          const previous = Math.sin(b.pitch);
          b.pitch = Math.sign(b.spin) * Math.min(Math.PI / 2, Math.abs(b.pitch + b.spin * dt));
          const advance = ((Math.sin(b.pitch) - previous) * b.h) / 2;
          b.x += Math.sin(b.yaw) * advance;
          b.z += Math.cos(b.yaw) * advance;
          b.y =
            b.floor + (Math.abs(Math.cos(b.pitch)) * b.h + Math.abs(Math.sin(b.pitch)) * b.d) / 2;
          if (Math.abs(b.pitch) >= Math.PI / 2) {
            b.tipping = false;
            b.spin = 0;
            landed++;
          }
          continue;
        }
        b.pitch += b.spin * dt;
        if (!b.tipping) b.roll -= 0.46 * b.spin * dt;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.y += (b.vy - 4.905 * dt) * dt;
        b.vy -= 9.81 * dt;
        const r =
          (Math.abs(Math.cos(b.pitch)) *
            (Math.abs(Math.sin(b.roll)) * b.w + Math.abs(Math.cos(b.roll)) * b.h) +
            Math.abs(Math.sin(b.pitch)) * b.d) /
          2;
        if (b.y < b.floor + r) {
          b.y = b.floor + r;
          if (b.tipping) {
            b.seated = true;
            b.vx = b.vy = b.vz = 0;
            continue;
          }
          b.vy = Math.abs(b.vy) * 0.13;
          b.spin *= 0.36;
          b.vx *= 0.42;
          b.vz *= 0.42;
        }
      }
      return landed;
    },
    /** @param origin - Lease offset. @param visit - Reuse the instance for
     * this slot until the next publication. @returns Count of assigned slots. */
    present(
      origin: Vec2,
      visit: (index: number, block: Readonly<Block>, x: number, z: number, scale: number) => void,
    ) {
      for (const [i, b] of pool.entries())
        visit(i, b, b.x - origin[0], b.z - origin[1], Math.max(0, Math.min(1, 7 - b.age)));
      return pool.length;
    },
  };
}
