import type { Vec3 } from "@scenurgy/contracts";

export interface BridgeLayoutControls {
  /** Independent populated rows on each side of the longitudinal aisle. */
  readonly rows: number;
  /** Distance between the aft entrance and the aft-most bank, in metres. */
  readonly aftClearance: number;
  /** Fraction of the available side bay between the aisle and outer shell. */
  readonly setback: number;
  /** Clear width between paired banks; the raised chair has side bypasses. */
  readonly aisleWidth: number;
  /** Independent toe-in, in radians; the opposite side is mirrored. */
  readonly bankYaw: number;
  readonly commandStation: boolean;
  readonly overhead: boolean;
}

export interface BridgeLayoutEnvelope {
  readonly aft: number;
  readonly nose: number;
  readonly floor: number;
  readonly ceiling: number;
  /** Width inside the hull at the specified longitudinal coordinate. */
  readonly span: (z: number) => number;
  /** Omitted for a flush deck. Heights are measured from the aft threshold. */
  readonly tier?: {
    /** Z of the riser across the room, in metres. */
    readonly top: number;
    /** Positive descent from the aft platform to the bow in metres. */
    readonly rise: number;
    /** Full transverse span of the inclined route, including both nosings. */
    readonly width: number;
    /** Horizontal distance from the crest to level ground. */
    readonly run: number;
  };
}

export const bridgeLayoutDefaults: BridgeLayoutControls = {
  rows: 2,
  aftClearance: 3.2,
  setback: 0.42,
  aisleWidth: 2.1,
  bankYaw: 0.18,
  commandStation: true,
  overhead: true,
};

export interface FittingFootprint {
  readonly width: number;
  readonly depth: number;
}

export interface BridgeFittingSite {
  readonly id: string;
  readonly position: Vec3;
  readonly yaw: number;
}

type GroundRect = {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
};

function footprint(site: BridgeFittingSite, size: FittingFootprint): GroundRect {
  if (
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.depth) ||
    size.width <= 0 ||
    size.depth <= 0
  ) {
    throw RangeError("Bridge fitting footprint must be finite and positive");
  }
  const [x, , z] = site.position;
  const c = Math.abs(Math.cos(site.yaw));
  const s = Math.abs(Math.sin(site.yaw));
  // A conservative rectangle is intentional: an aisle is a reserved free
  // volume, not a line that seats may hang over after they are rotated.
  const dx = (c * size.width + s * size.depth) / 2;
  const dz = (s * size.width + c * size.depth) / 2;
  return { x0: x - dx, x1: x + dx, z0: z - dz, z1: z + dz };
}

function validateRect(
  box: GroundRect,
  envelope: BridgeLayoutEnvelope,
  reserved: readonly GroundRect[],
  id: string,
  aisle: number,
) {
  const side =
    Math.min(envelope.span(box.z0), envelope.span((box.z0 + box.z1) / 2), envelope.span(box.z1)) /
    2;
  if (
    !Number.isFinite(side) ||
    box.z0 < envelope.aft + 0.2 ||
    box.z1 > envelope.nose - 0.2 ||
    box.x0 < -side + 0.2 ||
    box.x1 > side - 0.2
  ) {
    throw RangeError(`Bridge fitting ${id} intersects the shell`);
  }
  if (aisle > 0 && box.x0 < aisle / 2 && box.x1 > -aisle / 2) {
    throw RangeError(`Bridge fitting ${id} obstructs the centre aisle`);
  }
  if (reserved.some((r) => r.x0 < box.x1 && r.x1 > box.x0 && r.z0 < box.z1 && r.z1 > box.z0)) {
    throw RangeError(`Bridge fitting ${id} intersects another station`);
  }
}

/** On a raised bridge reserve the whole chair, a turning strip at the
 * head of the ramp and two one-person bypasses. In particular a wide
 * terminal that misses the ramp by its centre can still snag its edge.
 * These are circulation allowances in metres, not collision tolerances. */
const bypass = 1.1;
const returnGap = 0.28;

/** @param e - Hull in ship-local metres. @param controls - Required rows
 * per side. @param body - Rotated envelope of an entire station. @param
 * chair - Width reserved at the centre of the aft landing.
 * @returns Pairs ordered aft to fore with their level and lateral bounds.
 *
 * Grow each tier away from the riser. The hull is constant width aft and
 * monotonically narrows forward. Thus the first rows are the least
 * constrained, and either end can absorb a row that the other cannot fit.
 * This also handles a single row without straddling a step. */
function raisedRows(
  e: BridgeLayoutEnvelope,
  controls: BridgeLayoutControls,
  body: GroundRect,
  chair: number,
) {
  const t = e.tier;
  if (
    !t ||
    ![t.top, t.rise, t.width, t.run].every(Number.isFinite) ||
    t.top <= e.aft ||
    t.rise <= 0 ||
    t.width <= 0 ||
    t.run <= 0 ||
    t.top + t.run >= e.nose
  )
    throw RangeError("Invalid bridge deck tier");
  const rows: { z: number; y: number; aisle: number }[] = [];
  const pitch = body.z1 - body.z0 + 0.55; // service gap between neighbouring backs
  for (let i = 0; rows.length < controls.rows && i < controls.rows; i++) {
    for (const direction of [-1, 1]) {
      const z = t.top + direction * (returnGap + body.z1 + pitch * i);
      const hi = z + body.z1,
        lo = z + body.z0;
      const high = direction < 0;
      // Keep level stock clear of both lips, including the full projection
      // of a wing at a nonzero bank yaw. Two bypasses flank the chair.
      const obstacle = high
        ? chair
          ? chair + 2 * bypass
          : 0
        : lo < t.top + t.run + returnGap
          ? t.width
          : 0;
      const aisle = Math.max(controls.aisleWidth, obstacle);
      if (
        lo >= e.aft + controls.aftClearance &&
        hi <= e.nose - 0.2 &&
        Math.min(e.span(lo), e.span(hi)) / 2 >= aisle / 2 + 2 * body.x1 + 0.5
      ) {
        rows.push({ z, y: high ? e.floor : e.floor - t.rise, aisle });
        if (rows.length === controls.rows) break;
      }
    }
  }
  if (rows.length !== controls.rows)
    throw RangeError("Not enough level room for the requested bridge stations and aisle");
  return rows.sort((a, b) => a.z - b.z);
}

/** Resolve stations in ship-local metres, never relative to a camera or preset.
 * Oversized requests fail rather than silently dropping physical construction.
 * The elevated command fitting faces the bow. A historical flush deck has
 * no upper landing; retain its original forward centreline reservation. */
export function planBridgeFittings(
  envelope: BridgeLayoutEnvelope,
  bank: FittingFootprint,
  command: FittingFootprint,
  edits: Partial<BridgeLayoutControls> = {},
) {
  const p = { ...bridgeLayoutDefaults, ...edits };
  if (
    !Number.isInteger(p.rows) ||
    p.rows < 0 ||
    p.rows > 5 ||
    !Number.isFinite(p.aftClearance) ||
    p.aftClearance < 0.5 ||
    !Number.isFinite(p.setback) ||
    p.setback < 0 ||
    p.setback > 1 ||
    !Number.isFinite(p.aisleWidth) ||
    p.aisleWidth < 1.1 ||
    !Number.isFinite(p.bankYaw) ||
    Math.abs(p.bankYaw) > Math.PI / 3 ||
    ![envelope.aft, envelope.nose, envelope.floor, envelope.ceiling].every(Number.isFinite) ||
    envelope.nose - envelope.aft < 2 ||
    envelope.ceiling - envelope.floor < 2
  ) {
    throw RangeError("Invalid command bridge envelope or layout controls");
  }
  const occupied: GroundRect[] = [];
  const banks: BridgeFittingSite[] = [];
  const monitors: BridgeFittingSite[] = [];
  const aft = envelope.aft + p.aftClearance;
  const front = envelope.tier
    ? envelope.tier.top - bypass - command.depth / 2
    : envelope.nose - Math.max(1.5, command.depth * 0.95);
  const commandSite: BridgeFittingSite | undefined = p.commandStation
    ? { id: "command", position: [0, envelope.floor, front], yaw: 0 }
    : undefined;
  if (commandSite) {
    const box = footprint(commandSite, command);
    if (envelope.tier && box.z0 < envelope.aft + Math.max(p.aftClearance, bypass))
      throw RangeError("Insufficient command landing between the ramp and aft entrance");
    validateRect(box, envelope, occupied, commandSite.id, 0);
    occupied.push(box);
  }
  const bankEnd = p.commandStation ? front - command.depth / 2 - 0.35 : envelope.nose - 0.5;
  if (!envelope.tier && p.rows && bankEnd <= aft)
    throw RangeError("No longitudinal room for bridge stations");
  const yaw = p.bankYaw;
  const r = footprint({ id: "trial", position: [0, 0, 0], yaw }, bank);
  const raised = envelope.tier
    ? raisedRows(envelope, p, r, commandSite ? command.width : 0)
    : undefined;
  for (let i = 0; i < p.rows; i++) {
    const row = raised?.[i];
    const z = row?.z ?? aft + ((bankEnd - aft) * (i + 0.5)) / p.rows;
    const aisle = row?.aisle ?? p.aisleWidth;
    const left = aisle / 2 + r.x1 + 0.2;
    const right = Math.min(envelope.span(z + r.z0), envelope.span(z + r.z1)) / 2 - r.x1 - 0.3;
    if (left > right || !Number.isFinite(right))
      throw RangeError("No transverse room for bridge stations");
    const x = left + (right - left) * p.setback;
    for (const side of [-1, 1] as const) {
      const site = {
        id: `bank.${side < 0 ? "port" : "starboard"}.${String(i)}`,
        position: [side * x, row?.y ?? envelope.floor, z] as Vec3,
        yaw: side * yaw,
      };
      const box = footprint(site, bank);
      validateRect(box, envelope, occupied, site.id, aisle);
      occupied.push(box);
      banks.push(site);
      if (p.overhead) {
        monitors.push({
          id: site.id.replace("bank.", "monitor."),
          position: [side * x, envelope.ceiling, z] as Vec3,
          yaw: site.yaw,
        });
      }
    }
  }
  return { banks, monitors, command: commandSite };
}
