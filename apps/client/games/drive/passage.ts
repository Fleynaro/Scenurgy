import type { MotionVec } from "@scenurgy/asset-sdk";
import type { VehicleChassis } from "@scenurgy/vehicles-pack/motion";

function station<T>(points: readonly T[], i: number): T {
  const p = points[i];
  if (p === undefined) throw RangeError("Invalid deck index");
  return p;
}

/** Parked first-person inspection. The provider supplies a traversable
 * centreline, not a camera movie. Only the user advances through the hatch.
 * Travel distance, not segment count, defines both progress and speed. */
export class DeckPassage {
  private readonly lengths: number[] = [0];
  private readonly total: number;
  private readonly points: readonly MotionVec[];
  private readonly gaze = [0, 0, 0] as [number, number, number];
  private mode: "closed" | "opening" | "open" | "closing" = "closed";
  private travel = 0;
  private aperture = 0;
  readonly eye: [number, number, number] = [0, 0, 0];
  yaw = 0;
  constructor(port: NonNullable<VehicleChassis["passage"]>) {
    this.points = port.eyes;
    if (this.points.length < 2 || this.points.length > 48)
      throw RangeError("Invalid deck approach");
    for (let i = 1; i < this.points.length; i++) {
      const [x, y, z] = station(this.points, i - 1),
        [u, v, w] = station(this.points, i);
      const distance = Math.hypot(u - x, v - y, w - z);
      if (!Number.isFinite(distance) || distance < 0.05 || distance > 60)
        throw RangeError("Invalid deck segment");
      this.lengths.push(station(this.lengths, i - 1) + distance);
    }
    this.total = station(this.lengths, this.lengths.length - 1);
    this.pose();
  }
  get active() {
    return this.mode !== "closed";
  }
  get fraction() {
    return this.aperture * this.aperture * (3 - 2 * this.aperture);
  }
  get distance() {
    return this.travel;
  }
  prompt(speed: number) {
    if (!this.active)
      return Math.abs(speed) < 0.16 ? "F · Open side platform" : "Stop for side access";
    if (this.mode === "opening") return "Opening side platform";
    if (this.mode === "closing") return "Closing side platform";
    return "W/S · Walk deck · F · Return to drive";
  }
  interact(speed: number) {
    if (this.mode === "closed" && Math.abs(speed) < 0.16) this.mode = "opening";
    else if (this.mode === "open") this.mode = "closing";
    else return false;
    return true;
  }
  reset() {
    this.mode = "closed";
    this.aperture = this.travel = 0;
    this.pose();
  }
  /** A latched or partially lowered leaf always blocks traversal.
   * Rejoining the driver seat is a camera change, never a free-flight
   * translation back through the closed side of a parked vehicle. */
  step(dt: number, direction: number) {
    if (this.mode === "opening") {
      this.aperture = Math.min(1, this.aperture + dt * 0.82);
      if (this.aperture === 1) this.mode = "open";
    } else if (this.mode === "closing") {
      this.aperture = Math.max(0, this.aperture - dt * 0.82);
      if (!this.aperture) this.reset();
    } else if (this.mode === "open") {
      this.travel = Math.max(0, Math.min(this.total, this.travel + dt * 3.85 * direction));
      this.pose();
    }
    return this.active;
  }
  private point(distance: number, out: [number, number, number]) {
    let i = 1;
    while (i < this.lengths.length - 1 && distance > station(this.lengths, i)) i++;
    const t =
      (distance - station(this.lengths, i - 1)) /
      (station(this.lengths, i) - station(this.lengths, i - 1));
    const a = station(this.points, i - 1),
      b = station(this.points, i);
    for (const k of [0, 1, 2] as const) out[k] = a[k] + (b[k] - a[k]) * t;
  }
  private pose() {
    this.point(this.travel, this.eye);
    this.point(this.travel + 1.78, this.gaze);
    this.yaw = Math.atan2(this.gaze[0] - this.eye[0], this.gaze[2] - this.eye[2]);
  }
}
