import type { SiteDeckStack } from "@scenurgy/settlement-pack/fit-out";
import { siteRangeBehavior, type SiteGeometry, type SiteStyle } from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { doors, type Door } from "../plan/spec";
import type { Socket } from "../plan/spatial";
import { section, shoulder } from "../shell/section";
import { point } from "./readback";

/** An immutable author choice, not an in-play open or unlock command. */
export interface CellGate {
  /** Existing floor.bank.cell address, counting from the street and the back. */
  readonly unit: string;
  /** Same leaf construction used by the modular Levels workshop. */
  readonly door: Exclude<Door, "none">;
  /** Closed units have no through access or furnishing grant. */
  readonly open: boolean;
}

/** @param entries - A bounded, optional list of independently authored gates.
 * @returns A snapshot with a lossless, order-independent recipe component.
 * The host owns at most four storeys and six cells per bank. Reject a
 * second setting even when it repeats the first one verbatim. */
export function gateSchedule(entries: readonly CellGate[]) {
  if (!Array.isArray(entries) || entries.length > 8)
    throw RangeError("Too many private door grants");
  const selected = new Map<string, CellGate>();
  for (const { unit, door, open } of entries as readonly CellGate[]) {
    if (
      typeof unit !== "string" ||
      !/^[1-4]\.(?:left|right)\.[1-6]$/u.test(unit) ||
      selected.has(unit) ||
      !doors.slice(1).includes(door) ||
      typeof open !== "boolean"
    )
      throw RangeError("Invalid private door grant");
    selected.set(unit, { unit, door, open });
  }
  const pin = [
    "v1",
    ...[...selected.keys()].sort().map((unit) => {
      const setting = selected.get(unit);
      if (!setting) throw RangeError("Unknown door");
      return [unit, setting.door, setting.open ? "open" : "shut"].join(".");
    }),
  ].join("-");
  return { selected, pin };
}

/** @param index - Zero-based floor. @param bank - Left or right.
 * @param cell - Zero-based interval. @returns Address shared with privateCells. */
export function unitName(index: number, bank: number, cell: number) {
  return String(index + 1) + (bank ? ".right." : ".left.") + String(cell + 1);
}

/** @param x - Actual partition position. @param y - Host deck top.
 * @param z - Cell centre along the bank. @param head - Actual clear head.
 * @param via - Local socket. @param style - Admitted immutable palette.
 * @returns One true partition port. A gate and a bare opening can never
 * disagree about whether the same profile is chamfered or vaulted. */
export function unitPort(
  x: number,
  y: number,
  z: number,
  head: number,
  via: string,
  style: SiteStyle,
): Socket {
  return {
    via,
    yaw: x < 0 ? 0 : Math.PI,
    width: 1.68,
    height: head,
    at: [x, y, z],
    profile: style.period < 0.38 ? "arch" : "chamfer",
  };
}

/** @param h - Actual admitted stack. @param head - Height below the soffit.
 * @param selected - Frozen local choices. @param style - Exact host finish.
 * @param mesh - Locally issued, slot-authenticated skin.
 * @returns Whether every declared gate fits its host-derived outline. No
 * packet indices, tessellation order or mutable build-time skin are reused. */
export function verifyGates(
  h: SiteDeckStack,
  head: number,
  selected: ReadonlyMap<string, CellGate>,
  style: SiteStyle,
  mesh: SiteGeometry,
) {
  const expected = new Map<string, Set<string>>();
  // The contact face alone is insufficient: the reverse must be visible
  // from inside but must not become a *second* collider when projected.
  const sensors = new Map<string, number>();
  const stamps = (a: Vec3, b: Vec3, c: Vec3) => a.join(",") + ";" + b.join(",") + ";" + c.join(",");
  let matched = 0;
  for (const [i, [y]] of h.storeys.entries())
    for (const [bank, x] of h.banks.entries())
      for (let j = 0; j <= h.stations.length; j++) {
        const selectedGate = selected.get(unitName(i, bank, j));
        if (!selectedGate) continue;
        matched++;
        const z = ((h.stations[j - 1] ?? -h.halfDepth) + (h.stations[j] ?? h.halfDepth)) / 2;
        const via = "b" + String(bank) + "u" + String(j);
        const port = unitPort(x, y, z, head, via, style);
        const prefix = "common.f" + String(i) + ".socket." + via + ".";
        // For a bank running along Z, positive local U is +Z on the
        // left bank and -Z on the right. Compare the exact transferred
        // floats. At these authored scales a rotated trim cannot stand
        // in for a missing edge of the structural fan.
        const p = (u: number, v: number): Vec3 => [
          Math.fround(x),
          Math.fround(y + v),
          Math.fround(z - Math.sign(x) * u),
        ];
        const face = (suffix: string, a: Vec3, b: Vec3, c: Vec3) => {
          // A profiled spandrel can end in a point at a full-width jamb.
          if (
            a.every((v, k) => v === b[k]) ||
            b.every((v, k) => v === c[k]) ||
            c.every((v, k) => v === a[k])
          )
            return;
          for (const reverse of [false, true]) {
            const key = (reverse ? "outer." : "") + prefix + suffix;
            const set = expected.get(key) ?? new Set<string>();
            set.add(reverse ? stamps(a, c, b) : stamps(a, b, c));
            expected.set(key, set);
          }
        };
        for (const side of [-1, 1])
          sensors.set(prefix + "control." + String(side) + ".button.button", 0);
        const rim = section(port);
        const middle = p(0, head / 2);
        for (const [k, [u, v]] of rim.entries()) {
          const next = rim[(k + 1) % rim.length];
          if (!next) return false;
          const a = p(u, v),
            b = p(...next);
          // The horizontal crown closes the arch without any spandrel area.
          if (k + 1 < rim.length && next[1] !== v) {
            const left = p((Math.sign(u) * port.width) / 2, v),
              right = p((Math.sign(next[0]) * port.width) / 2, next[1]);
            face("spandrel.wall", left, a, b);
            face("spandrel.wall", left, b, right);
          }
          if (selectedGate.open) continue;
          const { door } = selectedGate;
          const leaf =
            door === "iris" ? Math.floor(k / 3) : door === "split" && k > shoulder ? 1 : 0;
          face(
            "door." + door + "." + String(leaf) + (door === "iris" && leaf % 2 ? ".rib" : ".wall"),
            middle,
            a,
            b,
          );
        }
      }
  if (matched !== selected.size) return false;
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const set = expected.get(run.part);
      if (!set && !sensors.has(run.part) && !run.part.includes(".door.")) continue;
      const behavior = siteRangeBehavior(batch, run);
      if (set) {
        if (!behavior.opaque || behavior.solid === run.part.startsWith("outer.")) return false;
        for (let j = run.firstFace * 3; j < (run.firstFace + run.faceCount) * 3; j += 3) {
          if (!set.delete(stamps(point(batch, j), point(batch, j + 1), point(batch, j + 2))))
            return false;
        }
      } else if (sensors.has(run.part)) {
        if (behavior.solid || !behavior.opaque) return false;
        sensors.set(run.part, (sensors.get(run.part) ?? 0) + run.faceCount);
      } else {
        const local = run.part.replace(/^outer\./u, "");
        // No undeclared leaf (even a render-only one) may occupy an open
        // address. Isolate the private socket scope from host façade labels.
        if (
          local.startsWith("common.") &&
          local.includes(".socket.") &&
          local.includes(".door.") &&
          (behavior.solid || /\.door\.\w+\.\d+\.(?:rib|wall)$/u.test(local))
        )
          return false;
      }
    }
  return (
    [...expected.values()].every((set) => set.size === 0) &&
    [...sensors.values()].every((n) => n === 12)
  );
}
