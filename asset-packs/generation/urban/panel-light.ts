import type { Instance, PageInput, ResolveRequest, XZ } from "../contracts";
import { boundsOf, dice, inBounds } from "../core/geometry";
import { touches } from "../core/spatial";
import { panelDoors } from "../resolver/regional";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import { panelTiles } from "./panel";
import type { Slot } from "./pockets";

export const ENTRY_PATH_LIGHT = "entry-path-light";
const provider = "streetscape.street-light";
const radius = 0.235;
const gap = 0.31;
const slop = 0.0001;

/** Installed native fixture controls: one short axial head, without an arm
 * reaching into the walk. The same stock has a real emitting lens, more
 * economical than extending the roadside pole or adding a light mesh to it. */
export const entryPathStock = {
  height: 2.7, radius: 0.055, arms: 0, central: true, base: 0.06,
  square: false, flutes: 0, collars: 0, width: 0.28, depth: 1,
  chamber: 0.1, flare: 1, round: true, bars: 0, hood: 0.055, crest: 0.02,
  light: 0xffe1b6, emission: 0.15,
} as const;

type Tile = NonNullable<ReturnType<typeof panelTiles>>[number];
type Site = Readonly<{ p: XZ; tile: Tile }>;
type Host = Readonly<{ instance: Instance; request: ResolveRequest }>;
const left = (r: Tile) => r.x - r.width / 2;
const right = (r: Tile) => r.x + r.width / 2;
const toe = (r: Tile) => r.z - r.depth / 2;
const end = (r: Tile) => r.z + r.depth / 2;

function inside(tile: Tile, p: XZ, inset = 0) {
  return p.x >= left(tile) + inset - slop && p.x <= right(tile) - inset + slop &&
    p.z >= toe(tile) + inset - slop && p.z <= end(tile) - inset + slop;
}

/** @param tiles - Exactly the installed paving's native disjoint strips.
 * @param approach - Real outermost stair toe/cross path in paving coordinates.
 * @param side - First side to try; a blocked lawn doesn't remove the other.
 * @returns A bounded sequence of sockets on grass, never in the actual walk.
 * Use the installed mesh AABB to confirm the native fixture fits the socket. */
export function* courtLightSites(tiles: readonly Tile[], approach: XZ, side: 1 | -1): Generator<Site> {
  const walk = tiles.find((t) =>
    t.use === "walk" && Math.abs(t.x - approach.x) <= slop && Math.abs(toe(t) - approach.z) <= 0.9 &&
    t.depth >= 1.1,
  );
  if (!walk) return;
  for (const s of [side, -side]) {
    const edge = s > 0 ? right(walk) : left(walk);
    const lawn = tiles.find((t) =>
      t.use === "grass" && Math.abs((s > 0 ? left(t) : right(t)) - edge) <= slop,
    );
    if (!lawn) continue;
    // Keep the foundation and head clear of the 2.4 m walking strip and the
    // low kerb that runs across the lawn end. Move along the same tile only.
    const x = edge + s * (radius + gap);
    for (const z of new Set([Math.max(toe(lawn), approach.z) + 0.58, toe(lawn) + 0.96])) {
      const p = { x, z };
      if (inside(lawn, p, radius + 0.13) && Math.abs(z - approach.z) <= 1.75)
        yield { p, tile: lawn };
    }
  }
}

function eligible(c: Instance["context"]) {
  return c?.region === "russia" && (c.era === "modern" || c.era === undefined) &&
    (c.urbanDetail ?? 1) > 0 && c.density !== 0;
}

function overlapsSlot(lot: Parcel, slot: Slot, at: XZ) {
  const p = relative(slot.at, lot.yaw + (slot.turn ?? 0), at);
  return Math.abs(p.x) < slot.width / 2 + radius + 0.12 &&
    Math.abs(p.z) < slot.depth / 2 + radius + 0.12;
}

/** Keep the stainless fixture and its signed light with the actual panel and
 * completed slab-court. Never grant a socket merely because one was planned.
 * On seams where the pair has different owners, leave a normal unlit apron. */
export async function panelPathLight(
  input: PageInput,
  lot: Parcel,
  host: Host,
  pad: Instance,
  slots: readonly Slot[],
): Promise<Instance | undefined> {
  const b = host.instance;
  if (input.lod === 2 || !eligible(b.context) || !eligible(pad.context) ||
      b.id !== lot.id || pad.id !== lot.id + ":paving" ||
      (b.providerId !== "russia.khrushchyovka" && b.providerId !== "russia.brezhnevka") ||
      host.request.providerId !== b.providerId || Math.cos(b.yaw - pad.yaw) < 1 - 1e-8 ||
      !inBounds(input.bounds, b.at) || !inBounds(input.bounds, pad.at) ||
      pad.providerId !== "base.public-paving" || pad.params?.layout !== "slab-court") return;
  const { width, depth, apron, garden, axes, rise } = pad.params;
  if (typeof width !== "number" || typeof depth !== "number" || typeof apron !== "number" ||
      typeof garden !== "number" || typeof axes !== "number" || typeof rise !== "number") return;
  const entries = panelDoors(host.request);
  const tiles = panelTiles(width, depth, apron, garden, axes, undefined, pad.params.centreSpur === true,
    typeof pad.params.shopAxis === "number" ? pad.params.shopAxis : undefined);
  if (!entries?.length || !tiles) return;
  const phase = dice(input.map.seed, b.id + ":entry-light-order");
  const ordered = phase < 0.5 ? entries : [...entries].reverse();
  for (const entry of ordered) {
    const approach = offset(b.at, b.yaw, ...entry.approach);
    const local = relative(pad.at, pad.yaw, approach);
    const first = dice(input.map.seed, b.id + ":" + entry.id + ":bollard-side") < 0.5 ? -1 : 1;
    for (const site of courtLightSites(tiles, local, first)) {
      const at = offset(pad.at, pad.yaw, site.p.x, site.p.z);
      const patch = corners(at, pad.yaw, radius * 2, radius * 2);
      if (!patch.every((p) => inBounds(input.bounds, p) && eligible(input.contextAt(p))) ||
          input.protectedLand?.(patch) ||
          slots.some((s) => s.id !== b.id && s.id !== pad.id && overlapsSlot(lot, s, at))) continue;
      const bounds = boundsOf(patch);
      if ((input.crop && !touches(bounds, input.crop)) ||
          input.reservations.some((r) => touches(r.bounds, bounds))) continue;
      input.signal?.throwIfAborted();
      const id = JSON.stringify([ENTRY_PATH_LIGHT, b.id, entry.id]);
      const seed = Math.floor(dice(input.map.seed, id) * 0x7fffffff);
      const context = input.contextAt(at);
      const result = await input.resolve({
        id, seed, context, classId: ENTRY_PATH_LIGHT, providerId: provider,
        streetside: "square", lod: input.lod, params: entryPathStock,
        maxWidth: 2 * radius, maxDepth: 2 * radius,
        ...(input.signal && { signal: input.signal }),
      });
      // A native refusal is an empty optional socket, not a different lamp
      // silently falling back into the footpath. No retries with altered stock.
      if (!result.asset) return;
      const { min, max, params, meshes } = result.asset;
      if (Math.max(Math.abs(min.x), Math.abs(max.x), Math.abs(min.z), Math.abs(max.z)) > radius ||
          !meshes.some((m) => (m.emission ?? 0) > 0)) return;
      // The exact slab has the same physical top across each grass strip.
      // Use it instead of resampling terrain below that installed course.
      return {
        id, classId: ENTRY_PATH_LIGHT, providerId: provider, source: b.source ?? lot.source,
        at: { ...at, y: pad.at.y + rise - min.y }, yaw: pad.yaw, context, params, meshes,
        ...(result.asset.contact && { contact: result.asset.contact }),
      };
    }
  }
  return undefined;
}
