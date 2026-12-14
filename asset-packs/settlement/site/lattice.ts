import { namedPair } from "./landings";
import type { SiteStockRegistry } from "../builders/site/stock";
import { validMask, validReaches } from "./reaches";
import { centreMaskWordLimit, validCentreMask } from "./centres";
import { acceptsGraph, topologyBytes, topologySize } from "./topology";
import { matchesParcel } from "./parcel";
import { siteFeatureKinds } from "./model";
import { validSiteMeasurements } from "./measured";
import type { Cell, SiteItem, SiteRequest, SiteStyle } from "./model";

/** Maximum number of registered stock bodies in one admitted Site. */
export const siteOwnerLimit = 80;

export const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** @param x - Column. @param z - Row. @param size - Square survey side.
 * @returns Row-major address or -1 outside the observed survey. */
export function address(x: number, z: number, size: number): number {
  return x >= 0 && z >= 0 && x < size && z < size ? z * size + x : -1;
}

/** @param index - Admitted row-major address. @param size - Width. @returns Local cell. */
export function cell(index: number, size: number): Cell {
  return [index % size, Math.floor(index / size)];
}

/** @param n - Integer key. @returns Bounded, stable 32-bit mixing result in [0,1). */
export function noise(n: number): number {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 0x100000000;
}

/** @param id - Semantic identity. @param seed - Branch seed. @returns Independent placement stream. */
export function itemKey(id: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h;
}

/** @param s - Normalized architectural controls. @returns True if inside the public bounds. */
function styleOK(s: SiteStyle): boolean {
  return (
    [s.period, s.richness].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) &&
    Number.isFinite(s.hue) &&
    s.hue >= 0 &&
    s.hue <= 360
  );
}

/** Check sizes before allocating dense arrays or iterating any caller-controlled coordinate range.
 * @param r - Typed specialist subproblem. @param stock - Trusted metric declarations, if installed. @returns Domain error or undefined. */
export function siteIssue(r: SiteRequest, stock?: SiteStockRegistry): string | undefined {
  try {
    return validateInput(r, stock);
  } catch {
    return "Malformed site input";
  }
}

/** @param r - An untrusted decoded request. @returns The first invalid domain, if present. */
function validateInput(r: SiteRequest, stock?: SiteStockRegistry): string | undefined {
  const int = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  const point = (p: readonly number[]) =>
    p.length === 2 && int(p[0] ?? NaN, 0, r.size - 1) && int(p[1] ?? NaN, 0, r.size - 1);
  if (
    !int(r.size, 5, 48) ||
    !Number.isFinite(r.cellSize) ||
    r.cellSize < 1 ||
    r.cellSize > 10 ||
    !Number.isSafeInteger(r.seed) ||
    !styleOK(r.style) ||
    !Number.isFinite(r.relief) ||
    r.relief < 0 ||
    r.relief > 40 ||
    !Number.isFinite(r.vegetation) ||
    r.vegetation < 0 ||
    r.vegetation > 1 ||
    !int(r.rivers, 0, 3) ||
    !int(r.lakes, 0, 3) ||
    r.items.length > siteOwnerLimit ||
    r.samples.length > r.size * r.size * 7 ||
    r.links.length > 8192
  )
    return "Survey bounds or work domain exceeded";
  if (r.measurements !== undefined) {
    if (!validSiteMeasurements(r.measurements)) return "Invalid measured Site requirements";
    const objects = new Map(r.items.map((item) => [item.id, item.form]));
    for (const m of r.measurements) {
      const typeOf = (role: string) => {
        const form = objects.get(role);
        return form && stock?.form(form)?.type;
      };
      const link = stock?.measurement(m.operation);
      const type = typeOf(m.role),
        peer = m.peer === undefined ? undefined : typeOf(m.peer);
      if (
        !type ||
        !link?.accepts(type) ||
        (m.peer === undefined ? link.acceptsPeer !== undefined : !peer || !link.acceptsPeer?.(peer))
      )
        return "Unlinked measured Site predicate";
    }
  }
  const ids = new Set<string>();
  let graphBytes = 0;
  let flights = 0,
    risers = 0;
  let maskWords = 0;
  for (const item of r.items) {
    // Only an independently registered metric reservation may exceed nine cells.
    // Reject compromised dimensions before allocating or iterating a projected area.
    if ("interiorInset" in item) return "Interior sampling is a placement outcome";
    const row = stock?.form(item.form);
    if (
      row?.approaches === "opposed/v1" &&
      (!item.entrance || item.bay || item.joint || item.support !== "land")
    )
      return "Invalid opposed joint";
    if (!acceptsGraph(row, item.topology)) return "Unbound stock graph";
    if (item.topology !== undefined) {
      const bytes = topologySize(item.topology);
      if (!bytes || (graphBytes += bytes) > topologyBytes) return "Invalid stock graph";
    }
    const maxSpan = row?.parcel ? r.size : 9;
    if (
      (row?.parcel && !matchesParcel(row, item, r.cellSize)) ||
      ids.has(item.id) ||
      typeof item.id !== "string" ||
      !item.id ||
      item.id.length > 128 ||
      typeof item.form !== "string" ||
      item.form.length === 0 ||
      typeof item.entrance !== "boolean" ||
      !styleOK(item.style) ||
      !int(item.width, 1, maxSpan) ||
      !int(item.depth, 1, maxSpan) ||
      item.width % 2 !== 1 ||
      item.depth % 2 !== 1 ||
      !Number.isSafeInteger(item.floors) ||
      item.floors < 1 ||
      item.floors > 12 ||
      !["land", "water"].includes(item.support)
    )
      return "Invalid or duplicate stock role";
    // Match the grounded controller's independent per-frame rehearsal
    // allowance. Reject before generating even the first candidate mesh.
    if (
      row?.stepsPerStorey !== undefined &&
      !(row.stepSlots && item.floors === 1) &&
      (item.floors < 2 ||
        (flights += item.floors - 1) > 8 ||
        (risers += (item.floors - 1) * row.stepsPerStorey) > 64)
    )
      return "Stair rehearsal budget exceeded";
    if (item.pin && !point(item.pin)) return "Anchor outside the survey";
    if (item.centreMask !== undefined) {
      if (!validCentreMask(item.centreMask, r.size * r.size)) return "Invalid centre mask";
      maskWords += item.centreMask.length;
      if (maskWords > centreMaskWordLimit) return "Centre mask work domain exceeded";
    }
    if (item.facing !== undefined && !int(item.facing, 0, 3)) return "Invalid authored facing";
    if (item.region) {
      const [x, z, xx, zz] = item.region;
      if (
        (item.region as readonly number[]).length !== 4 ||
        !point([x, z]) ||
        !point([xx, zz]) ||
        x > xx ||
        z > zz
      )
        return "Invalid inclusive stock region";
    }
    if (
      item.allowedCells &&
      (item.allowedCells.length > r.size * r.size ||
        item.allowedCells.some((i) => !int(i, 0, r.size * r.size - 1)))
    )
      return "Invalid surveyed footprint mask";
    ids.add(item.id);
  }
  if (!validSelections(r, ids, stock) || !validReaches(r))
    return "Invalid terrain selection or population";
  for (const s of r.samples)
    if (
      !point(s.at) ||
      !["water", "forest", "rock", "road", "exclude", "height", "clear"].includes(s.layer) ||
      !Number.isFinite(s.value) ||
      s.value < 0 ||
      s.value > 1
    )
      return "Invalid survey sample";
  const opposed = new Set(
    r.items
      .filter((item) => stock?.form(item.form)?.approaches === "opposed/v1")
      .map((item) => item.id),
  );
  for (const l of r.links)
    if (
      (l.terminals !== undefined &&
        (l.kind !== "connect" ||
          l.from === l.to ||
          l.via !== undefined ||
          !namedPair(l.terminals) ||
          (l.terminals[0] === "rear" && !opposed.has(l.from)) ||
          (l.terminals[1] === "rear" && !opposed.has(l.to)))) ||
      !ids.has(l.from) ||
      !ids.has(l.to) ||
      !["near", "apart", "west", "north", "connect"].includes(l.kind) ||
      !Number.isFinite(l.distance) ||
      (l.kind === "connect" && l.distance !== 1) ||
      (l.via !== undefined &&
        (l.kind !== "connect" ||
          l.from === l.to ||
          typeof l.via !== "string" ||
          (!r.features?.some((f) => f.id === l.via && f.kind === "river" && f.crossing) &&
            !r.crossings?.some((c) => c.id === l.via)))) ||
      l.distance < 0
    )
      return "Invalid spatial relation";
  return undefined;
}

/** @param item - Fully paired role; an unattached provider cannot opt itself in.
 * @param stock - Exact host registry, never a flag from a worker reply.
 * @returns Whether this role consumes measured floor cells instead of a terrain pad. */
export function measuredBay(item: SiteItem | undefined, stock?: SiteStockRegistry) {
  const bay = item?.bay;
  return (
    !!bay &&
    !!stock?.policy.contacts.some(
      (c) =>
        c.parent === bay.parent &&
        c.dependency === bay.dependency &&
        c.interior?.coverage === "floor-union/v1",
    )
  );
}

/** @param r - Validated survey size and quantities.
 * @param stock - Pinned contract for nested reservation semantics.
 * @param ids - Unique stock owners. @returns Whether all references are local,
 * finite and bounded, including cold reads of retained construction data. */
function validSelections(r: SiteRequest, ids: ReadonlySet<string>, stock?: SiteStockRegistry) {
  const fs = r.features ?? [],
    ls = r.featureLinks ?? [],
    groups = r.populations ?? [];
  const list = (value: unknown): boolean => Array.isArray(value);
  if (
    !list(fs) ||
    fs.length > 16 ||
    !list(ls) ||
    ls.length > 512 ||
    !list(groups) ||
    groups.length > 80
  )
    return false;
  const names = new Set(fs.map((f) => f.id));
  const bound = (n: number) => Number.isInteger(n) && n >= 0 && n <= 96;
  if (
    names.size !== fs.length ||
    fs.filter((f) => f.kind === "river").length > r.rivers ||
    fs.filter((f) => f.kind === "lake").length > r.lakes
  )
    return false;
  for (const f of fs) {
    if (
      typeof f.id !== "string" ||
      !f.id ||
      f.id.length > 128 ||
      !siteFeatureKinds.includes(f.kind)
    )
      return false;
    // The worker and save decoder can deliver structurally typed but untrusted wire data.
    const marker: unknown = f.crossing;
    if (marker !== undefined && (marker !== true || f.kind !== "river" || !f.allowedCells))
      return false;
    if (f.allowedCells !== undefined && !validMask(f.allowedCells, r.size * r.size)) return false;
    if (
      f.area !== undefined &&
      (f.kind === "river" ||
        f.kind === "lake" ||
        !Number.isInteger(f.area) ||
        f.area < 1 ||
        f.area > r.size * r.size)
    )
      return false;
    if (
      f.near &&
      (f.near.feature === f.id || !names.has(f.near.feature) || !bound(f.near.distance))
    )
      return false;
  }
  const assigned = new Set<string>(),
    variables = new Set<string>();
  for (const g of groups) {
    if (
      !list(g.ids) ||
      !list(g.members) ||
      !g.role ||
      variables.has(g.role) ||
      !Number.isInteger(g.min) ||
      !Number.isInteger(g.max) ||
      g.min < 1 ||
      g.max > 80 ||
      g.ids.length < g.min ||
      g.ids.length > g.max ||
      g.members.length > g.ids.length ||
      new Set(g.members).size !== g.members.length ||
      !g.members.every((id) => g.ids.includes(id))
    )
      return false;
    if (g.occupied) {
      const [lower, upper] = g.occupied;
      if (
        !Number.isInteger(lower) ||
        !Number.isInteger(upper) ||
        lower < 0 ||
        upper < lower ||
        upper > r.size * r.size
      )
        return false;
      const members = r.items.filter((i) => g.ids.includes(i.id));
      if (!members.some((i) => measuredBay(i, stock))) {
        const cells = members.reduce((n, i) => n + i.width * i.depth, 0);
        if (cells < lower || cells > upper) return false;
      }
    }
    variables.add(g.role);
    for (const id of g.ids) {
      if (!ids.has(id) || assigned.has(id)) return false;
      assigned.add(id);
    }
  }
  return ls.every(
    (l) =>
      ids.has(l.role) &&
      names.has(l.feature) &&
      bound(l.distance) &&
      (["near", "apart"].includes(l.kind) || (l.kind === "inside" && l.distance === 0)),
  );
}
