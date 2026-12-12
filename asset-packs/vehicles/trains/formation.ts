import { ContractFault } from "@scenurgy/contracts";
import {
  parameters,
  engines,
  motor,
  kinds,
  reject,
  freightKinds as freightRoles,
} from "./parameters";
import type { TrainParameters, Kind } from "./parameters";
import { followTrack, local, place } from "./track";
import type { Stock, Placement, RailPath, Frame } from "./track";

/** A repeated motif with arbitrary stock order. Overrides affect this occurrence only.
 * Gear and equipment use the same schema as the stand-alone vehicle. */
export interface CarSpec {
  readonly kind: Kind;
  readonly overrides?: Partial<TrainParameters>;
  readonly reverse?: boolean;
  readonly cab?: boolean;
  readonly level?: number;
}
/** A block repeats as a unit, e.g. [sleeper, sleeper, diner] twice. */
export interface Group {
  readonly cars: readonly CarSpec[];
  readonly repeat?: number;
}
/** Bounded public planning request. A supplied path or group is authoritative.
 * The gallery's compact selectors are simply a second way to write groups. */
export type TrainRequest = Partial<TrainParameters> & {
  readonly groups?: readonly Group[];
  readonly path?: RailPath;
};
/** Placed envelope. All lengths are metres, including the actual fitted pitch. */
interface Envelope extends Stock {
  readonly p: TrainParameters;
  readonly cab: boolean;
  readonly height: number;
  readonly deck: number;
  readonly pitch: number;
  readonly diameter: number;
  readonly level?: number;
}
/** The following beam in the current car's axes. This is the only neighbour
 * data a flexible inter-car connection needs. */
export interface Link extends Frame {
  readonly width: number;
  readonly deck: number;
  readonly enclosed: boolean;
}
/** A worker demand with an independent level and stable occurrence identity. */
export interface Member extends Envelope, Placement {
  readonly index: number;
  readonly id: string;
  readonly next?: Link;
  readonly first: boolean;
}
/** @param value - Untrusted JSON element. @returns Whether an object read would fail. */
const isMissing = (value: unknown) => value === null || value === undefined;
const has = (list: readonly string[], kind: string) => list.includes(kind);
/** @param p - Admitted controls. @returns The stock sequence implied by
 * an abbreviated head, repeating service block and optional driving trailer. */
function editor(p: TrainParameters): CarSpec[] {
  const units: CarSpec[] = [];
  for (let i = 0; i < p.heads; i++) {
    units.push({ kind: p.kind });
    if (p.tender && p.kind === "steam") units.push({ kind: "tender" });
  }
  const block = [
    [p.groupA, p.countA],
    [p.groupB, p.countB],
    [p.groupC, p.countC],
  ] as const;
  for (let i = 0; i < p.repeats; i++)
    for (const [kind, n] of block)
      if (kind !== "none")
        for (let j = 0; j < n; j++) {
          units.push({ kind });
          if (units.length > 64) reject("repeats");
        }
  if (p.tail !== "none") units.push({ kind: p.tail, reverse: p.reverseTail });
  return units;
}
/** @param groups - Typed but potentially restored from wire data.
 * @returns First-to-last expansion after bounding every multiplicative term. */
function expand(groups: readonly Group[]): CarSpec[] {
  if (!Array.isArray(groups) || !groups.length || groups.length > 64) reject("groups");
  const units: CarSpec[] = [];
  for (const g of groups as readonly Group[]) {
    if (
      isMissing(g) ||
      typeof g !== "object" ||
      Object.keys(g).some((k) => !["cars", "repeat"].includes(k)) ||
      !Array.isArray(g.cars) ||
      !g.cars.length
    )
      reject("cars");
    const n = g.repeat ?? 1;
    if (!Number.isInteger(n) || n < 1 || n * g.cars.length + units.length > 64) reject("repeat");
    for (const car of g.cars as readonly CarSpec[]) {
      if (
        isMissing(car) ||
        typeof car !== "object" ||
        Object.keys(car).some(
          (k) => !["kind", "reverse", "cab", "overrides", "level"].includes(k),
        ) ||
        !kinds.includes(car.kind) ||
        (car.cab !== undefined && typeof car.cab !== "boolean") ||
        (car.reverse !== undefined && typeof car.reverse !== "boolean") ||
        (car.level !== undefined && ![0, 1, 2].includes(car.level))
      )
        reject("cars");
      if (car.overrides !== undefined) parameters(car.overrides);
    }
    for (let i = 0; i < n; i++) units.push(...(g.cars as readonly CarSpec[]));
  }
  return units;
}
/** @param p - Shared design. @param spec - Local assignment. @param i - Index.
 * @param total - Length of the formation. @returns Fitted dimensions. Nominal
 * axle spacing contracts first, then the diameter if necessary. The wheels
 * always clear the floor and each neighbouring wheel by at least 6 cm. */
function fit(p: TrainParameters, spec: CarSpec, i: number, total: number): Envelope {
  const localPins = spec.overrides ?? {};
  const custom = p.customCar && i === p.position - 1;
  const q = {
    ...p,
    serial: (p.serial + i) % 10000,
    ...(custom ? { bodyPaint: p.customPaint } : {}),
    ...localPins,
    kind: spec.kind,
  };
  const length =
    localPins.length ??
    (custom
      ? p.customLength
      : spec.kind === "tender"
        ? p.tenderLength
        : i < p.heads
          ? p.length
          : p.carLength);
  const { bogies, axles, width } = q;
  // Each bogie must fit within its share, with a service gap between frames.
  // A rail vehicle with more axles than space is not physically realisable.
  const available = (length - 0.32) / bogies - 0.18;
  const diameter = Math.min(q.wheelDiameter, (available + 0.06) / axles - 0.06);
  if (diameter < 0.43)
    throw new ContractFault(
      "InvalidRequirement",
      "/trains/axles",
      "Wheelsets do not fit the chassis",
    );
  const pitch =
    axles === 1
      ? 0
      : Math.min((available - diameter) / (axles - 1), Math.max(q.axlePitch, diameter + 0.06));
  const wheelbase = (axles - 1) * pitch;
  const minPivot = ((bogies - 1) * (wheelbase + diameter + 0.18)) / 2;
  const maxPivot = (length - wheelbase - diameter - 0.32) / 2;
  const pivot = minPivot + (Math.max(0, maxPivot - minPivot) * q.pivotSpread) / 100;
  const level =
    spec.level ??
    (custom && p.customLevel !== "inherit"
      ? ["near", "mid", "far"].indexOf(p.customLevel)
      : undefined);
  const end = i === 0 || i === total - 1;
  return {
    p: q,
    length,
    width,
    bogies,
    pitch,
    diameter,
    wheelbase,
    pivot,
    deck: ["steam", "monorail", "maglev"].includes(q.kind)
      ? q.deck
      : Math.max(q.deck, diameter + q.sillDepth + 0.04),
    height: q.kind === "doubleDeck" ? q.doubleHeight : q.height,
    cab: spec.cab ?? (has(engines, q.kind) || (end && has(motor, q.kind))),
    reverse: (spec.reverse ?? false) !== (custom && p.turnCar),
    ...(level === undefined ? {} : { level }),
  };
}
/** @param p - Alignment and user radius. @param cars - Fitted stock.
 * @returns Sampled local guide. The extra length reserves clearance for inside
 * corners. A circular arc spans less than a half-turn even with 64 cars. */
function guide(p: TrainParameters, cars: readonly Envelope[]): RailPath {
  const run = cars.reduce((s, d) => s + d.length + p.gap + 2, 0) * 1.12;
  if (p.alignment === "straight")
    return {
      kind: "path",
      vertices: [
        [0, 0],
        [0, -run],
      ],
    };
  const radius = Math.max(run / 2.8, p.curveRadius);
  const vertices: [number, number][] = [[0, 0]];
  // Integrate heading at the midpoint of every chord. Reverse the curvature
  // halfway through an S, preserving the tangent at the inflection.
  const n = Math.min(4000, Math.ceil(run / 0.5)),
    step = run / n;
  let x = 0,
    z = 0;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * step;
    const yaw =
      ((p.alignment === "left" ? -1 : 1) *
        (p.alignment === "serpentine" ? Math.min(s, run - s) : s)) /
      radius;
    x += Math.sin(yaw) * step;
    z -= Math.cos(yaw) * step;
    vertices.push([x, z]);
  }
  return { kind: "path", vertices };
}
/** @param raw - Sparse stock controls or an explicit ordered programme.
 * @returns Immutable-by-contract car demands. Never call a nested worker.
 * The caller may request one, several or all members in any detail order. */
export function planTrain(raw: TrainRequest = {}): readonly Member[] {
  const { groups, path, ...controls } = raw;
  const p = parameters(controls),
    specs = groups === undefined ? editor(p) : expand(groups);
  if (specs.length > 64 || (p.customCar && p.position > specs.length)) reject("position");
  const cars = specs.map((s, i) => fit(p, s, i, specs.length));
  const frames = followTrack(path === undefined ? guide(p, cars) : path, cars, p.gap);
  return cars.map((d, i) => {
    const f = frames[i],
      n = frames[i + 1],
      other = cars[i + 1];
    if (!f) reject("path");
    const next =
      n && other
        ? {
            origin: local(f, place(n, [0, 0, ((other.reverse ? -1 : 1) * other.length) / 2])),
            yaw: n.yaw - f.yaw + (other.reverse ? Math.PI : 0),
            width: other.width,
            deck: other.deck,
            enclosed: !has(engines, other.p.kind) && !has(freightRoles, other.p.kind),
          }
        : undefined;
    return {
      ...d,
      ...f,
      index: i,
      id: "train.car" + String(i),
      first: i === 0,
      ...(next ? { next } : {}),
    };
  });
}
