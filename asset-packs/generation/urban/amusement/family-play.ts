import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import type { Asset, Bounds, ResolveRequest, Values } from "../../contracts";
import { dice } from "../../core/geometry";
import { footprint, measure, type Part, type Stock } from "./landscape";

const epsilon = .0001;
const passage = 2.2;
const margin = .32;
const padKey = "family-pad";
const jointReach = .018;
const equipment = new Set(["play-slide", "climbing-frame", "sandpit", "bench"]);

/** @param x - Horizontal centre across the main park walk. @param z -
 * Longitudinal centre. @param w - Span across X. @param d - Span across Z.
 * @returns One horizontal reservation in local metres. */
function rectangle(x: number, z: number, w: number, d: number): Bounds {
  return { min: { x: x - w / 2, z: z - d / 2 }, max: { x: x + w / 2, z: z + d / 2 } };
}

/** @param a - Candidate horizontal envelope. @param b - Existing stock.
 * @returns Whether their interiors overlap, allowing a shared end joint. */
function overlaps(a: Bounds, b: Bounds) {
  return a.min.x < b.max.x - epsilon && a.max.x > b.min.x + epsilon &&
    a.min.z < b.max.z - epsilon && a.max.z > b.min.z + epsilon;
}

/** @param fitting - Exact grounded child bearing on the named pad.
 * @param pad - Its own resilient activity surface, never the main walk.
 * @returns Narrow permission for intentional stacking, not a bypass of
 * conflicts with any other fitting, path, tree or gate. */
export function familyOnPad(fitting: Part, pad: Part): boolean {
  if (fitting.on !== padKey || pad.key !== padKey || !equipment.has(fitting.asset.classId) ||
      pad.asset.classId !== "public-paving" ||
      Math.abs(fitting.at.y + fitting.asset.min.y - pad.at.y - pad.asset.max.y) > epsilon) return false;
  const a = footprint(fitting), b = footprint(pad);
  return a.min.x >= b.min.x + margin - epsilon && a.max.x <= b.max.x - margin + epsilon &&
    a.min.z >= b.min.z + margin - epsilon && a.max.z <= b.max.z - margin + epsilon;
}

/** @param link - The new primary-to-play course, including its 18 mm
 * end supports. @param host - Its proven same-grade main walk or play pad.
 * @returns True only for the narrow construction joint, never ordinary
 * overlap with clearance leases, other routes, furniture or devices. */
export function familyJoins(link: Part, host: Part): boolean {
  if (link.key !== "family-link" || (host.key !== "walk" && host.key !== padKey) ||
      link.asset.classId !== "public-paving" || host.asset.classId !== "public-paving" ||
      Math.abs(link.at.y + link.asset.max.y - host.at.y - host.asset.max.y) > epsilon) return false;
  const a = footprint(link), b = footprint(host);
  const lap = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  return lap > epsilon && lap <= jointReach + epsilon &&
    a.min.z >= b.min.z - epsilon && a.max.z <= b.max.z + epsilon;
}

/** @param branch - Native connector finishing at the two certified faces.
 * @returns The same structural course with two shallow, real end bearings.
 * Near bevels otherwise leave no walk contact exactly on their shared lip.
 * Both bearings sit 6 mm below the two decks, never over the finished floor. */
function withJointStock(branch: Part): Part {
  const { asset } = branch, span = asset.max.z - asset.min.z, thickness = .012;
  const centreY = asset.max.y - .006 - thickness / 2;
  const joints = [-1,1].map(side => {
    const part = parseLocalId(side > 0 ? "family-joint-east" : "family-joint-west", "/family-link");
    const box = makeBeveledBox({ id: part, slot: part, size: [jointReach * 2, thickness, span], radius: 0,
      steps: 1, materialScale: 1, pose: { position: [side > 0 ? asset.max.x : asset.min.x, centreY, 0], rotation: [0,0,0,1] } });
    return { part, material: "family-joint-stone", stock: "stone" as const,
      color: [.42,.425,.415] as const, metallic: 0, roughness: .88,
      positions: box.positions, normals: box.normals, indices: box.indices, surfaces: box.surfaces.map(s => ({ ...s, part })) };
  });
  return { ...branch, asset: { ...asset, min: { ...asset.min, x: asset.min.x - jointReach },
    max: { ...asset.max, x: asset.max.x + jointReach }, meshes: [...asset.meshes, ...joints] } };
}

/** @param request - Signed parent with its immutable seed and theme.
 * @param pier - A linear boardwalk rather than an axial garden path.
 * @param preferred - Side opposite the separate attraction, tried first.
 * @param path - The original public walk; its boarding ports never change.
 * @param existing - All earlier accepted play, queue and landscaping leases.
 * @param stock - Resolver for the original public-space and paving assets.
 * @returns An indivisible family destination separate from the ticket queue,
 * or no fit. The outer envelope remains subject to ordinary ground/water,
 * service, street and authored reservation checks in required placement. */
export async function familyPlayCourt(
  request: ResolveRequest, pier: boolean, preferred: number, path: Part, existing: readonly Part[], stock: Stock,
): Promise<readonly Part[] | undefined> {
  const walk = footprint(path);
  const draw = (tag: string) => dice(request.seed, "court:family-play:" + tag);
  const old = (request.context?.cost ?? .45) < .37;
  const wear = old ? .36 : .14;
  const timber = pier ? 0x99795b : 0x896e53;
  const render = (key: string, c: string, p: string, params: Values) => measure(stock, request.lod, key, c, p, params);
  const activity = pier ? "climbing-frame" : "play-slide";
  const active = await render("family-active", activity, "public-space." + activity, pier ? {
    radius: 1.19 + .01 * Math.floor(draw("radius") * 9), height: 1.48, sides: 8, tiers: 3,
    convexity: .62, alternate: true, footRing: false, frame: "metal", metal: 0x416361, trim: 0xb99163, wear,
  } : {
    width: .56, deck: .87 + .01 * Math.floor(draw("deck") * 11), run: 1.92, ladder: .48,
    rungs: 4, timberDeck: true, paint: 0x5b7465, timber, wear,
  });
  const sand = await render("family-sand", "sandpit", "public-space.sandpit", {
    width: (pier ? 2.08 : 2.36) + .05 * Math.floor(draw("sand-width") * 5), depth: pier ? 1.48 : 1.82,
    ledge: .22, planks: 2, paired: !pier, sand: 0xc3b091, timber, wear,
  });
  const watcher = await render("family-seat", "bench", "streetscape.waiting-seats", {
    places: 2, gap: 0, armStep: 0, armEnds: true, shell: "wood", wood: timber, wear,
  });
  if (!active || !sand || !watcher) return;

  const blockers: Bounds[] = [];
  for (const p of existing) {
    if (p === path) continue;
    let asset = p.asset;
    if (p.key.startsWith("seat") || p.key.startsWith("light")) {
      const controls = { ...asset.params };
      delete controls.lod;
      const levels = await render(p.key, asset.classId, asset.providerId, controls);
      if (!levels) return;
      asset = levels;
    }
    blockers.push(footprint({ ...p, asset }));
  }
  /** @param b - A surveyed reserved shape. @returns Whether every existing
   * shape leaves the full floor clear, with a small construction margin. */
  function clear(b: Bounds) {
    const expanded: Bounds = { min: { x: b.min.x - .055, z: b.min.z - .055 },
      max: { x: b.max.x + .055, z: b.max.z + .055 } };
    return blockers.every(other => !overlaps(expanded, other));
  }
  /** Place the taller activity in the back half, sand play in the short
   * street half and the supervising seat along the far wall. The opening
   * extends into the full unoccupied middle of the pad. */
  const padWidth = pier ? 8.15 : 7.45;
  const padDepth = pier ? 7.95 : 9.2;
  const rear = pier ? .86 : 0;
  const low = Math.max(walk.min.z + passage / 2 + .28, pier ? walk.min.z : walk.min.z + padDepth / 2 + .75);
  const high = Math.min(walk.max.z - passage / 2 - .3, walk.max.z - padDepth / 2 + rear - .25);
  const stations = Array.from({ length: Math.max(0, 1 + Math.floor((high - low) / .16)) }, (_, i) => high - i * .16);
  if (draw("gate-order") < .48) stations.reverse();
  let site: { edge: number; hand: number; run: number; centre: number; courtX: number } | undefined;
  for (const hand of [preferred, -preferred]) {
    const edge = hand > 0 ? walk.max.x : walk.min.x;
    for (const run of [1.8, 3.1, 4.7, 6.3, 8.1, 9.6]) {
      const courtX = edge + hand * (run + padWidth / 2);
      const centre = stations.find(z => clear(rectangle(edge + hand * run / 2, z, run, passage)) &&
        clear(rectangle(courtX, z - rear, padWidth, padDepth)));
      if (centre !== undefined) { site = { edge, hand, run, centre, courtX }; break; }
    }
    if (site) break;
  }
  if (!site) return;
  const { edge, hand, run, centre, courtX } = site;
  const rise = path.asset.max.y;
  /** @param key - Address of one independent bearing course. @param b -
   * Horizontal envelope used in clearance. @returns Exact native geometry
   * sharing the original path's plane and edges, not a decal or overlay. */
  async function course(key: string, b: Bounds): Promise<Part | undefined> {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
    const a = await stock(key, "public-paving", "base.public-paving", { width: w, depth: d, rise });
    if (!a.asset || Math.abs(a.asset.max.y - rise) > epsilon ||
        Math.abs(a.asset.min.x + w / 2) > epsilon || Math.abs(a.asset.max.x - w / 2) > epsilon ||
        Math.abs(a.asset.min.z + d / 2) > epsilon || Math.abs(a.asset.max.z - d / 2) > epsilon) return;
    const asset: Asset = key !== padKey ? a.asset : { ...a.asset,
      meshes: a.asset.meshes.map(m => m.part === "kerb" ? m : { ...m, material: "family-resilient-floor",
        stock: "rubber", color: pier ? [.26,.315,.295] : [.36,.285,.228], metallic: 0, roughness: .91 }),
    };
    return { key, asset, at: { x: (b.max.x + b.min.x) / 2, y: path.at.y, z: (b.max.z + b.min.z) / 2 }, yaw: 0 };
  }
  const branch = await course("family-link", rectangle(edge + hand * run / 2, centre, run, passage));
  const pad = await course(padKey, rectangle(courtX, centre - rear, padWidth, padDepth));
  if (!branch || !pad) return;
  const b = footprint(pad), x = courtX - hand * .68;
  const farX = courtX + hand * (padWidth / 2 - .87);
  const floor = pad.at.y + pad.asset.max.y;
  const behind = (b.min.z + margin + centre - passage / 2 - .33) / 2;
  const ahead = (b.max.z - margin + centre + passage / 2 + .12) / 2;
  const fittings: Part[] = [
    { key: "family-active", asset: active, at: { x, y: floor - active.min.y, z: behind }, yaw: 0, on: padKey },
    { key: "family-sand", asset: sand, at: { x, y: floor - sand.min.y, z: ahead }, yaw: 0, on: padKey },
    { key: "family-seat", asset: watcher, at: { x: farX, y: floor - watcher.min.y, z: behind }, yaw: -hand * Math.PI / 2, on: padKey },
  ];
  const access = rectangle(courtX, centre, padWidth, passage);
  if (fittings.some(p => !familyOnPad(p,pad) || overlaps(footprint(p), access))) return;
  const joined = withJointStock(branch);
  if (!familyJoins(joined, path) || !familyJoins(joined, pad)) return;
  return [joined,pad,...fittings];
}
