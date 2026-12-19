import type {
  Area,
  Context,
  Feature,
  Issue,
  Line,
  Need,
  Pin,
  Values,
  VectorMap,
  XZ,
} from "../contracts";
import { LAND_USE_AREAS, LAND_USES, RIVER_CONTINUATIONS } from "../contracts";
import { LIMITS } from "./geometry";
import { REGIONAL_STYLES } from "../regions";

type Obj = Record<string, unknown>;
type PointMM = Readonly<{ x: bigint; z: bigint }>;
const AREA = [
  "forest",
  "field",
  "lake",
  "sea",
  "land",
  "mountain",
  "city",
  "settlement",
  "district",
  "room",
  "cave",
  "context",
] as const;
const LINE = ["river", "road", "tram", "corridor"] as const;
const POINT = ["object", "cave", "room", "entry", "exit"] as const;
const BASE = ["id", "kind", "role", "context", "priority", "floor"];
const NEED = ["classId", "providerId", "params", "context", "yaw"];
const AXES = [
  "gothic",
  "royal",
  "scifi",
  "cost",
  "centrality",
  "density",
  "warmth",
  "snow",
  "winter",
  "roadWear",
  "wetness",
  "riverfront",
  "parkPaths",
  "industry",
  "overheadUtilities",
  "parkingMarkings",
  "walkLeftDemand",
  "walkRightDemand",
  "urbanDetail",
  "urbanSpread",
  "urbanRelief",
  "cultivation",
  "plantCover",
];
const REGIONS = REGIONAL_STYLES.map((style) => style.id);
const LEGAL_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/u;
const LEGAL_CONTROL = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;

class Refused extends Error {
  constructor(readonly issue: Issue) {
    super(issue.message);
  }
}

function refuse(
  message: string,
  source?: string,
  code: Issue["code"] = "invalid",
): never {
  throw new Refused({
    code,
    message,
    ...(source !== undefined ? { source } : {}),
  });
}

function plain(value: unknown, name: string, source?: string): Obj {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    refuse(name + " must be an object.", source);
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== null && prototype !== Object.prototype)
    refuse(name + " must be a plain JSON object.", source);
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor))
      refuse(name + " must contain JSON values.", source);
  }
  return value as Obj;
}

function keys(value: Obj, names: readonly string[], source?: string): void {
  for (const key of Object.keys(value))
    if (!names.includes(key))
      refuse("Unknown field: " + key + ".", source, "unsupported");
}

function select<const T extends string>(
  value: unknown,
  variants: readonly T[],
  name: string,
  source?: string,
): T {
  if (typeof value !== "string" || !variants.includes(value as T))
    refuse("Unsupported " + name + ".", source, "unsupported");
  return value as T;
}

function id(value: unknown, label: string, source?: string): string {
  if (typeof value !== "string" || !LEGAL_ID.test(value))
    refuse("Invalid " + label + ".", source);
  return value;
}

function num(
  value: unknown,
  limit: readonly [number, number],
  name: string,
  source?: string,
  integral = false,
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < limit[0] ||
    value > limit[1] ||
    (integral && !Number.isSafeInteger(value))
  ) {
    refuse(
      name +
        " must be " +
        (integral ? "an integer" : "a finite number") +
        " in [" +
        limit.join(", ") +
        "].",
      source,
    );
  }
  return value || 0;
}

function values(value: unknown, source: string): Values {
  const o = plain(value, "params", source);
  if (Object.keys(o).length > 64)
    refuse("Too many asset parameters.", source, "budget");
  const entries: [string, string | number | boolean][] = [];
  for (const [key, param] of Object.entries(o)) {
    if (!LEGAL_CONTROL.test(key) || key === "constructor")
      refuse("Invalid parameter key: " + key + ".", source);
    if (typeof param === "number" && Number.isFinite(param))
      entries.push([key, param || 0]);
    else if (
      typeof param === "boolean" ||
      (typeof param === "string" && param.length <= 256)
    )
      entries.push([key, param]);
    else refuse("Invalid scalar parameter: " + key + ".", source);
  }
  return Object.freeze(Object.fromEntries(entries));
}

/** Decode the independent axes. Only exterior world/ground contours can zone land. */
function context(value: unknown, source?: string, allowLandUse = false): Context {
  const o = plain(value, "context", source);
  keys(o, ["era", "region", "tradition", "landUse", ...AXES], source);
  const entries: [string, string | number][] = [];
  if (o.landUse !== undefined) {
    if (!allowLandUse)
      refuse("Land use applies only to exterior world or city, settlement, district and context areas.", source, "unsupported");
    entries.push(["landUse", select(o.landUse, LAND_USES, "land use", source)]);
  }
  if (o.era !== undefined)
    entries.push([
      "era",
      select(o.era, ["medieval", "modern", "scifi"], "era", source),
    ]);
  if (o.region !== undefined)
    entries.push(["region", select(o.region, REGIONS, "region", source)]);
  if (o.tradition !== undefined)
    entries.push([
      "tradition",
      select(
        o.tradition,
        ["timber-merchant", "warm-masonry", "rural-croft"],
        "tradition",
        source,
      ),
    ]);
  for (const axis of AXES)
    if (o[axis] !== undefined)
      entries.push([axis, num(o[axis], [0, 1], axis, source)]);
  return Object.freeze(Object.fromEntries(entries));
}

function need(o: Obj, source: string): Need {
  return Object.freeze({
    classId: id(o.classId, "asset class", source),
    ...(o.providerId !== undefined
      ? { providerId: id(o.providerId, "provider", source) }
      : {}),
    ...(o.params !== undefined ? { params: values(o.params, source) } : {}),
    ...(o.context !== undefined ? { context: context(o.context, source) } : {}),
    ...(o.yaw !== undefined
      ? { yaw: num(o.yaw, [-2 * Math.PI, 2 * Math.PI], "yaw", source) }
      : {}),
  });
}

function point(input: unknown, source: string): XZ {
  const o = plain(input, "vertex", source);
  keys(o, ["x", "z"], source);
  const q = (v: unknown, axis: string) =>
    Math.round(
      num(v, [-LIMITS.coordinate, LIMITS.coordinate], axis, source) * 1000,
    ) / 1000 || 0;
  return Object.freeze({ x: q(o.x, "x"), z: q(o.z, "z") });
}

const same = (a: XZ | PointMM, b: XZ | PointMM) => a.x === b.x && a.z === b.z;
const mm = (p: XZ): PointMM => ({
  x: BigInt(Math.round(p.x * 1000)),
  z: BigInt(Math.round(p.z * 1000)),
});
const turn = (a: PointMM, b: PointMM, c: PointMM) =>
  (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
const between = (a: bigint, b: bigint, c: bigint) =>
  (a <= c && c <= b) || (b <= c && c <= a);
const on = (a: PointMM, b: PointMM, c: PointMM) =>
  between(a.x, b.x, c.x) && between(a.z, b.z, c.z);

function intersects(a: PointMM, b: PointMM, c: PointMM, d: PointMM): boolean {
  // Integer AABBs reject most pairs before spending BigInt products.
  if (
    (!between(a.x, b.x, c.x) &&
      !between(a.x, b.x, d.x) &&
      !between(c.x, d.x, a.x)) ||
    (!between(a.z, b.z, c.z) &&
      !between(a.z, b.z, d.z) &&
      !between(c.z, d.z, a.z))
  )
    return false;
  const cSide = turn(a, b, c);
  const dSide = turn(a, b, d);
  const aSide = turn(c, d, a);
  const bSide = turn(c, d, b);
  return (
    (cSide === 0n && on(a, b, c)) ||
    (dSide === 0n && on(a, b, d)) ||
    (aSide === 0n && on(c, d, a)) ||
    (bSide === 0n && on(c, d, b)) ||
    (cSide !== 0n &&
      dSide !== 0n &&
      aSide !== 0n &&
      bSide !== 0n &&
      cSide > 0n !== dSide > 0n &&
      aSide > 0n !== bSide > 0n)
  );
}

function topology(p: readonly XZ[], isArea: boolean, source: string): void {
  const v = p.map(mm);
  const n = v.length;
  const edges = isArea ? n : n - 1;
  let doubleArea = 0n;
  for (let i = 0; i < edges; ++i) {
    const a = v[i]!;
    const b = v[(i + 1) % n]!;
    if (same(a, b))
      refuse("Consecutive vertices collapse on the millimetre grid.", source);
    doubleArea += a.x * b.z - a.z * b.x;
    // Consecutive edges may meet, but may not double back on each other.
    if (isArea || i + 2 < n) {
      const c = v[(i + 2) % n]!;
      if (turn(a, b, c) === 0n && (on(a, b, c) || on(b, c, a)))
        refuse("Adjacent edges overlap.", source);
    }
    for (let j = i + 2; j < edges; ++j) {
      if (isArea && i === 0 && j === n - 1) continue;
      if (intersects(a, b, v[j]!, v[(j + 1) % n]!))
        refuse("Geometry self-intersects.", source);
    }
  }
  if (isArea && doubleArea === 0n)
    refuse("Polygon has zero area after quantization.", source);
}

function array(
  value: unknown,
  cap: number,
  name: string,
  source?: string,
): readonly unknown[] {
  if (!Array.isArray(value)) refuse(name + " must be an array.", source);
  if (value.length > cap)
    refuse(name + " exceeds its budget (" + cap + ").", source, "budget");
  // Array.from turns holes into undefined, which the per-element decoder refuses.
  return Array.from(value);
}

type Budget = { vertices: number; required: number; riverContinuations: number; roadContinuations: number };

/** Resolve ids after sorting so references do not depend on stroke order. */
function checkCircuits(drawing: readonly Feature[]) {
  const installed = drawing.filter(
    (f): f is Area => f.kind === "area" && !!f.enclosure,
  );
  if (!installed.length) return;
  if (installed.length > 12)
    refuse(
      "At most twelve enclosed districts per map.",
      installed[12]?.id,
      "budget",
    );
  const byId = new Map(drawing.map((f) => [f.id, f]));
  const used = new Set<string>();
  for (const f of installed) {
    const request = f.enclosure;
    if (!request) continue;
    const line = byId.get(request.approach);
    if (line?.kind !== "line" || line.role !== "road")
      refuse(
        "Gate approach must name an existing road: " + request.approach,
        f.id,
      );
    if (used.has(line.id))
      refuse(
        "Two enclosures cannot claim the same gate approach.",
        f.id,
        "conflict",
      );
    used.add(line.id);
    if (line.width === undefined || line.width < 2.5 || line.width > 6.35)
      refuse("A gate needs a road 2.5–6.35 m wide: " + line.id, f.id);
    if (request.outer && request.inner) {
      if (request.outer === request.inner)
        refuse("The two walls need different contours.", f.id);
      for (const key of [request.outer, request.inner]) {
        const value = byId.get(key);
        if (value?.kind !== "area" || value.role !== "context")
          refuse("A wall contour must name a drawn Context area: " + key, f.id);
      }
    }
  }
}

function enclosure(raw: unknown, source: string, role: Area["role"]) {
  if (role !== "city" && role !== "district")
    refuse("An enclosure belongs to a city or district.", source);
  const o = plain(raw, "enclosure", source);
  keys(o, ["approach", "outer", "inner"], source);
  if ((o.outer === undefined) !== (o.inner === undefined))
    refuse("Select both wall contours or leave both on Auto.", source);
  return Object.freeze({
    approach: id(o.approach, "approach", source),
    ...(o.outer !== undefined
      ? {
          outer: id(o.outer, "outer wall", source),
          inner: id(o.inner, "inner wall", source),
        }
      : {}),
  });
}

function features(
  raw: readonly unknown[],
  mode: VectorMap["mode"],
): readonly Feature[] {
  const ids = new Set<string>();
  const budget: Budget = { vertices: 0, required: 0, riverContinuations: 0, roadContinuations: 0 };
  return Object.freeze(
    raw
      .map((item) => {
        const o = plain(item, "feature");
        const source = id(o.id, "feature id");
        if (ids.has(source)) refuse("Duplicate feature id.", source);
        ids.add(source);
        const kind = select(o.kind, ["area", "line", "point"], "feature kind", source);
        const areaRole = kind === "area" ? select(o.role, AREA, "area role", source) : undefined;
        const landScope = mode === "exterior" && areaRole !== undefined && LAND_USE_AREAS.includes(areaRole);
        const common = {
          id: source,
          ...(o.priority !== undefined
            ? {
                priority: num(
                  o.priority,
                  [-1000, 1000],
                  "priority",
                  source,
                  true,
                ),
              }
            : {}),
          ...(o.context !== undefined
            ? { context: context(o.context, source, landScope) }
            : {}),
          ...(o.floor !== undefined
            ? {
                floor: num(
                  o.floor,
                  [-LIMITS.floor, LIMITS.floor],
                  "floor",
                  source,
                  true,
                ),
              }
            : {}),
        };
        if (o.floor !== undefined && mode === "exterior")
          refuse("Floor only applies in interior mode.", source, "unsupported");
        if (kind === "point") {
          if (++budget.vertices > LIMITS.vertices)
            refuse("Map vertex budget exceeded.", source, "budget");
          keys(
            o,
            [...BASE, "at", "need", "width", "depth", "height", "yaw"],
            source,
          );
          const role = select(o.role, POINT, "point role", source);
          if (
            (mode === "exterior" && ["entry", "exit", "room"].includes(role)) ||
            (mode === "interior" && role === "cave")
          )
            refuse(
              "Point role does not apply to this mode.",
              source,
              "unsupported",
            );
          if ((role === "object") !== (o.need !== undefined))
            refuse("Only object pins carry a required asset class.", source);
          const request =
            o.need === undefined
              ? undefined
              : need(plain(o.need, "need", source), source);
          if (o.need !== undefined)
            keys(plain(o.need, "need", source), NEED, source);
          const yaw =
            o.yaw === undefined
              ? undefined
              : num(o.yaw, [-2 * Math.PI, 2 * Math.PI], "yaw", source);
          if (
            yaw !== undefined &&
            request?.yaw !== undefined &&
            yaw !== request.yaw
          )
            refuse("Pin and asset orientation disagree.", source, "conflict");
          if (request && ++budget.required > LIMITS.required)
            refuse("Required asset budget exceeded.", source, "budget");
          const p: Pin = {
            ...common,
            kind,
            role,
            at: point(o.at, source),
            ...(request ? { need: request } : {}),
            ...(yaw !== undefined ? { yaw } : {}),
            ...(o.width !== undefined
              ? { width: num(o.width, [0.1, 128], "width", source) }
              : {}),
            ...(o.depth !== undefined
              ? { depth: num(o.depth, [0.1, 128], "depth", source) }
              : {}),
            ...(o.height !== undefined
              ? { height: num(o.height, [0.1, 128], "height", source) }
              : {}),
          };
          return Object.freeze(p);
        }
        const list = array(
          o.points,
          LIMITS.verticesPerFeature,
          "Feature vertices",
          source,
        ).map((v) => point(v, source));
        if (kind === "area" && list.length > 1 && same(list[0]!, list.at(-1)!))
          list.pop();
        if (list.length < (kind === "area" ? 3 : 2))
          refuse("Too few distinct vertices.", source);
        budget.vertices += list.length;
        if (budget.vertices > LIMITS.vertices)
          refuse("Map vertex budget exceeded.", source, "budget");
        const railRing =
          kind === "line" && o.role === "tram" && same(list[0]!, list.at(-1)!);
        if (railRing && list.length < 4)
          refuse(
            "A tram ring needs three distinct stations and a closing vertex.",
            source,
          );
        topology(
          railRing ? list.slice(0, -1) : list,
          kind === "area" || railRing,
          source,
        );
        const points = Object.freeze(list);
        if (kind === "line") {
          keys(o, [...BASE, "points", "width", "height", "continuation"], source);
          const role = select(o.role, LINE, "line role", source);
          if ((mode === "interior") !== (role === "corridor"))
            refuse(
              "Line role does not apply to this mode.",
              source,
              "unsupported",
            );
          if (role !== "corridor" && role !== "tram" && o.height !== undefined)
            refuse(
              "Line height applies only to corridors and trams.",
              source,
              "unsupported",
            );
          if (role !== "river" && role !== "road" && o.continuation !== undefined)
            refuse("Continuation applies only to rivers and roads.", source, "unsupported");
          const continuation = o.continuation === undefined ? undefined
            : select(o.continuation, RIVER_CONTINUATIONS, role + " continuation", source);
          if (continuation) {
            const key = role === "road" ? "roadContinuations" : "riverContinuations";
            budget[key] += continuation === "both" ? 2 : 1;
            if (budget[key] > LIMITS[key])
              refuse((role === "road" ? "Road" : "River") + " continuation endpoint budget exceeded.", source, "budget");
          }
          const elevated =
            role === "tram" && o.height !== undefined && o.height !== 0;
          const cap: readonly [number, number] =
            role === "river"
              ? [8, 160]
              : role === "road"
                ? [2, 30]
                : role === "tram"
                  ? [elevated ? 18 : 10.6, 24]
                  : [0.8, 24];
          const l: Line = {
            ...common,
            kind,
            role,
            points,
            ...(continuation && { continuation }),
            ...(o.width !== undefined
              ? { width: num(o.width, cap, "width", source) }
              : {}),
            ...(o.height !== undefined
              ? {
                  height: num(
                    o.height,
                    role === "tram"
                      ? elevated
                        ? [6.4, 9]
                        : [0, 0]
                      : [1.8, 16],
                    "height",
                    source,
                  ),
                }
              : {}),
          };
          return Object.freeze(l);
        }
        keys(o, [...BASE, "points", "required", "enclosure"], source);
        if (areaRole === undefined) refuse("Missing exterior area role.", source);
        const role = areaRole;
        if (
          (mode === "interior" &&
            !["room", "cave", "context"].includes(role)) ||
          (mode === "exterior" && role === "room")
        )
          refuse(
            "Area role does not apply to this mode.",
            source,
            "unsupported",
          );
        const localIds = new Set<string>();
        const required =
          o.required === undefined
            ? undefined
            : Object.freeze(
                array(
                  o.required,
                  LIMITS.required,
                  "Required assets",
                  source,
                ).map((i) => {
                  const entry = plain(i, "required asset", source);
                  keys(entry, [...NEED, "id", "count"], source);
                  const name = id(entry.id, "required asset id", source);
                  if (localIds.has(name))
                    refuse(
                      "Duplicate required asset id: " + name + ".",
                      source,
                    );
                  localIds.add(name);
                  const count =
                    entry.count === undefined
                      ? undefined
                      : num(
                          entry.count,
                          [1, LIMITS.required],
                          "count",
                          source,
                          true,
                        );
                  budget.required += count ?? 1;
                  if (budget.required > LIMITS.required)
                    refuse("Required asset budget exceeded.", source, "budget");
                  return Object.freeze({
                    ...need(entry, source),
                    id: name,
                    ...(count !== undefined ? { count } : {}),
                  });
                }),
              );
        const a: Area = {
          ...common,
          kind,
          role,
          points,
          ...(required !== undefined ? { required } : {}),
          ...(o.enclosure !== undefined
            ? { enclosure: enclosure(o.enclosure, source, role) }
            : {}),
        };
        return Object.freeze(a);
      })
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  );
}

export function validateMap(input: unknown): {
  map?: VectorMap;
  issues: readonly Issue[];
} {
  try {
    const o = plain(input, "Map");
    keys(o, ["version", "seed", "mode", "features", "context"]);
    if (o.version !== 1)
      refuse("Unsupported vector map version.", undefined, "unsupported");
    const mode = select(o.mode, ["exterior", "interior"], "mode");
    const map: VectorMap = Object.freeze({
      version: 1,
      mode,
      seed: num(
        o.seed,
        [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
        "seed",
        undefined,
        true,
      ),
      features: features(array(o.features, LIMITS.features, "Features"), mode),
      ...(o.context !== undefined ? { context: context(o.context, undefined, mode === "exterior") } : {}),
    });
    checkCircuits(map.features);
    if (
      new TextEncoder().encode(JSON.stringify(map)).byteLength >
      LIMITS.sourceBytes
    )
      refuse("Map source byte budget exceeded.", undefined, "budget");
    return { map, issues: [] };
  } catch (error) {
    if (error instanceof Refused) return { issues: [error.issue] };
    throw error;
  }
}
