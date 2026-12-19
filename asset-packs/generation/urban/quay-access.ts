import type { Context, PageInput, Surface } from "../contracts";
import { boundsOf, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { roadY } from "./district";
import type { Parcel } from "./frontage";
import { address, corners, distance, heading, occupies, offset, relative, sweep } from "./metric";
import type { streets } from "./network";
import { allocate } from "./projection";
import { accessCourses, accessParams, type AccessCurve } from "./quay-access-paving";

type Plan = ReturnType<typeof streets>;
const signed = (c: Context, density: number) =>
  c.region === "russia" && (c.era === undefined || c.era === "modern") &&
  (c.riverfront ?? 0) > 0 && (c.density ?? density) >= 0.4 &&
  (c.urbanDetail ?? 1) >= 0.45 && (c.industry ?? 0) < 0.45;
const section = 3.46; // Centre of the constant 2.50..4.42 m socket in the clear river walk.
const distanceLimit = 23;

/** @param accepted - The registered parcels ahead of the optional river walk.
 * @param banks - River courses and their true endpoints after arbitration.
 * @param plan - Actual trimmed carriageways and sidewalks.
 * @param input - Same signed ownership and protected masks as the paths.
 * @param surface - Surveyed support. No new terrain cut or grading claim.
 * @returns Independent curved, gentle connectors; unconnected ends are
 * still public turning points, not an unverified route across a road. */
export function quayAccess(
  accepted: readonly Parcel[], banks: readonly Parcel[], plan: Plan,
  input: PageInput, surface: Surface,
): Parcel[] {
  const bearing = surface.bearing;
  if (!bearing || !banks.length) return [...banks];
  const plots = spatialIndex([...accepted, ...banks].map(value => ({ bounds: value.bounds, value })));
  const publicSpace = spatialIndex(plan.paved.map(value => ({ bounds: value.run.bounds, value })));
  const borders = spatialIndex(input.map.features.flatMap(f => {
    if (f.kind !== "area" || !f.context || !["riverfront", "density", "era", "region", "urbanDetail",
      "industry"].some(k => f.context?.[k] !== undefined)) return [];
    return f.points.map((p, i) => {
      const value = sweep(f.points[(i + f.points.length - 1) % f.points.length] ?? p, p, 0);
      return { bounds: value.bounds, value };
    });
  }));
  const kerbs = spatialIndex(plan.pieces.flatMap(piece => {
    const { route, yaw, at } = piece;
    const link = route.links[0];
    if (piece.classId !== "road" || route.links.length !== 1 || !link || link.bend ||
        link.deck || link.use || link.transitOnly || route.tram?.length || plan.heritage.has(piece.id))
      return [];
    const a = route.nodes[link.from], b = route.nodes[link.to];
    if (!a || !b || a.y !== b.y || Math.abs(a.y + at.y - roadY) > 1e-5) return [];
    const fit = allocate(link);
    if (Math.min(fit.walkLeft ?? 0, fit.walkRight ?? 0) < 1.05) return [];
    const first = offset(at, yaw, a.x, a.z), last = offset(at, yaw, b.x, b.z);
    return [{ bounds: expand(boundsOf([first, last]), link.width / 2),
      value: { id: piece.id, first, yaw: heading(first, last), length: distance(first, last),
        radius: link.width / 2 } }];
  }));
  const claims: { bank: Parcel; side: number; lot: Parcel; length: number }[] = [];
  for (const bank of banks) {
    if (bank.roadWidth !== 0 || !bank.promenade) continue;
    for (const side of [-1, 1]) {
      if (!(side < 0 ? bank.promenade.start : bank.promenade.end)) continue;
      const tip = offset(bank.at, bank.yaw, side * bank.width / 2, section);
      type Claim = (typeof claims)[number];
      let best: Claim | undefined;
      for (const kerb of kerbs(expand(boundsOf([tip]), distanceLimit))) {
        if (Math.abs(Math.sin(kerb.yaw - bank.yaw)) < 0.57) continue;
        for (const beforeTurn of [2.6, 3.85, 5.7]) {
          const turn = offset(tip, bank.yaw, side * beforeTurn, 0);
          const measured = relative(kerb.first, kerb.yaw, turn);
          const coast = Math.sign(measured.x);
          const leg = Math.abs(measured.x) - kerb.radius;
          if (!coast || leg < 2 || leg > distanceLimit || measured.z <= 3.6 ||
              measured.z >= kerb.length - 3.6) continue;
          const join = offset(kerb.first, kerb.yaw, coast * kerb.radius, measured.z);
          if (relative(bank.at, bank.yaw, join).z > -5.3 || distance(tip, join) > distanceLimit) continue;
          const curve: AccessCurve = [tip, offset(tip, bank.yaw, side * beforeTurn * 0.83, 0),
            offset(join, kerb.yaw, coast * Math.min(leg * 0.56, 4.8), 0), join];
          const sections = accessCourses(curve);
          if (!sections.length) continue;
          const points = sections.flatMap(({ left, right }) => [left, right]), bounds = boundsOf(points);
          // Even in an oblique section all vertices must stay outside the
          // exact host kerb. The exception is not a hole in other road masks.
          if (points.some(p => coast * relative(kerb.first, kerb.yaw, p).x < kerb.radius - 1e-7 ||
                surface.wetDistance(p) < 23.74 || (surface.seaDistance?.(p) ?? Infinity) < 65 ||
                !signed(input.contextAt(p), bank.density)) ||
              input.reservations.some(r => touches(r.bounds, bounds))) continue;
          const road = publicSpace(bounds), prior = plots(expand(bounds, 0.2)),
            limits = borders(bounds);
          const blocked = sections.some((a, i) => {
            const b = sections[i + 1];
            if (!b) return false;
            const quad = [a.left, a.right, b.right, b.left], box = boundsOf(quad);
            if (limits.some(q => occupies(quad, q)) || input.protectedLand?.(quad) ||
                road.some(p => p.id !== kerb.id && occupies(quad, p.run))) return true;
            for (const p of prior) {
              if (p.id === bank.id || !touches(p.bounds, expand(box, 0.2))) continue;
              if (p.courtLink || p.bank || p.ribbonPocket || p.returns.length) return true;
              const reach = p.verge + p.kerbReach;
              const property = corners(offset(p.at, p.yaw, 0, reach / 2), p.yaw,
                Math.max(p.width, p.pavingWidth) + 0.4, p.depth + reach + 0.4);
              if (pointInPolygon(a.left, property) || property.some((v, j) =>
                occupies(quad, sweep(property[(j + property.length - 1) % property.length] ?? v, v, 0))))
                return true;
            }
            // Also require sections after the mouth to extend outward from
            // their receiving walk, not over the first tree or its benches.
            if (quad.some(p => side * relative(bank.at, bank.yaw, p).x < bank.width / 2 - 1e-7))
              return true;
            const g = bearing(quad);
            return !g || g.min < 4.999 || g.max > 5.001;
          });
          if (blocked) continue;
          const at = { x: (bounds.min.x + bounds.max.x) / 2, z: (bounds.min.z + bounds.max.z) / 2 };
          if (!signed(input.contextAt(at), bank.density)) continue;
          const width = bounds.max.x - bounds.min.x + 0.001, depth = bounds.max.z - bounds.min.z + 0.001;
          const id = address(bank.source, "quay-access", tip.x.toFixed(4), tip.z.toFixed(4), side, kerb.id);
          const lot: Parcel = {
            id, at, yaw: 0, width, depth, bounds, pavingWidth: width, source: bank.source,
            context: input.contextAt(at), verge: 0, kerbReach: 0, roadWidth: 0, returns: [],
            density: bank.density, centerScore: 0, urbanity: bank.urbanity, court: true,
            village: false, exposed: false, station: 0, count: 1, block: 0, corridor: kerb.id,
            quayAccess: { id, at, width, depth, y: 5, options: [{
              classId: "public-paving", params: accessParams(at, curve),
            }] },
          };
          const length = beforeTurn + leg;
          if (!best || length < best.length - 0.0001 ||
              (Math.abs(length - best.length) <= 0.0001 && id < best.lot.id))
            best = { bank, side, lot, length };
        }
      }
      if (best) claims.push(best);
    }
  }
  // A long curve must not join over a competing public approach. Keep
  // only one claim at a shared envelope, in source-address order.
  const votes = spatialIndex(claims.map(value => ({ bounds: value.lot.bounds, value })));
  const links = claims.filter(c => !votes(c.lot.bounds).some(o => o.lot.id < c.lot.id));
  const connected = new Set(links.map(l => address(l.bank.id, l.side)));
  return banks.map<Parcel>(bank => {
    if (!bank.promenade) return bank;
    return { ...bank, promenade: { ...bank.promenade,
      ...(connected.has(address(bank.id, -1)) && { gateStart: true as const }),
      ...(connected.has(address(bank.id, 1)) && { gateEnd: true as const }),
    } };
  }).concat(links.map(l => l.lot));
}
