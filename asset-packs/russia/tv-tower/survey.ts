import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { V } from "@scenurgy/buildings-pack/houses/draft";
import type { TvTower } from "./parameters";
import { deck, lantern, mast } from "./crown";
import { rollPosts } from "./turned";
import { frame } from "./frame";
import { point, Shop, turn } from "./stock";

/** @param s - Survey and drawing budget. @param i - Stable occurrence number.
 * @param platforms - Actual deck stations.
 * Drum radomes face radially outward. Their attachment starts at the closest
 * real ring joint, not on an ideal cylinder between corners. The perimeter
 * follows two parallel planes; only the cladding side is a many-sided sheet. */
function relay(s: Shop, i: number, platforms: ReadonlyMap<number, { id: string; radius: number }>) {
  const { d, p, detail } = s,
    id = "relay" + String(i);
  if (d.random(id + ".loss") < p.neglect * 0.55) return;
  // A low-discrepancy progression spreads repeats without coupling them
  // to weathering. Zero vertical spread makes one circular relay bank.
  const height = p.dishLevel + p.dishSpread * (((i * 0.381966 + 0.2) % 1) - 0.5);
  const index = Math.min(p.stages - 1, Math.max(1, Math.round(p.stages * height)));
  const deckAt = platforms.get(index);
  const a = (turn * (p.bearing + i * p.dishStep)) / 360,
    joint = s.yaw + index * p.clock * s.step;
  const angle = joint + s.step * Math.round((a - joint) / s.step);
  const { r, y } = s.node(index),
    radius = p.dish / 2,
    offset = 0.63 * radius + 0.35;
  // If a deck shares the ring, mount OUTSIDE its rim, never through it.
  const h = deckAt ? y + p.slab / 2 : y;
  const post = deckAt ? point(a, deckAt.radius * 0.91, h) : point(angle, r, h),
    center = point(a, (deckAt?.radius ?? r) + offset, h);
  d.group(id, "MicrowaveRelay", center, deckAt?.id ?? "bay" + String(index));
  d.beam(id + ".mount", "AntennaBracket", "metal", post, center, 0.21, 0.2, { parent: id });
  const segments = Math.max(6, Math.floor(s.segments * 0.65)),
    width = 0.63 * radius;
  const x = Math.sin(a),
    z = Math.cos(a);
  if (d.interactive && detail >= 0)
    s.round.set(id + ".rim", { origin: center, axis: [x, 0, z], slope: 0 });
  const rim = (b: number, t: number): V => [
    center[0] + x * t + z * radius * Math.cos(b),
    center[1] + radius * Math.sin(b),
    center[2] + z * t - x * radius * Math.cos(b),
  ];
  const front: V[] = [],
    rear: V[] = [];
  for (let j = 0; j < segments; j++) {
    const b = (j * turn) / segments,
      c = ((j + 1) * turn) / segments;
    const high = rim(b, width),
      low = rim(b, 0);
    front.push(high);
    rear.push(low);
    const norm: V = [z * Math.cos(b), Math.sin(b), -x * Math.cos(b)];
    d.face(id + ".rim", "DrumCasing", "metal", norm, [low, high, rim(c, width), rim(c, 0)], {
      parent: id,
    });
    if (detail >= 2)
      d.beam(id + ".ring", "RadomeLip", "dark", high, rim(c, width), 0.041, 0.043, { parent: id });
  }
  d.face(id + ".front", "Radome", "panel", [x, 0, z], front, { parent: id });
  d.face(id + ".back", "DrumBack", "metal", [-x, 0, -z], rear, { parent: id });
}

/** @param p - Validated authored parameters, never a preset identifier.
 * @param seed - Local integer for surface lots and missing fittings.
 * @param level - 0 near, 1 mid, 2 far. @param interactive - Local inspection only.
 * @param signal - Cancellation checked before work and between bays.
 * @param quality - Presentation geometry, independent from PBR resolution.
 * @returns One survey, its contact stock and nominal placement allowance.
 * No invisible entries, real-world tower load rating or climb controller. */
export function surveyTvTower(
  p: TvTower,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey & { readonly round: Shop["round"] } {
  signal?.throwIfAborted();
  const s = new Shop(p, seed, level, interactive, quality);
  // Locate the slabs before making a ladder. Its rails must stop at
  // the underside and resume at the walking surface of each plate.
  const landings = new Set<number>();
  const platforms = new Map<number, { id: string; radius: number }>();
  let previous = 0,
    area = 0;
  for (let j = 0; j < p.decks; j++) {
    const f = p.low + ((p.high - p.low) * j) / Math.max(1, p.decks - 1);
    // Snap to a genuine ring, reserving enough distinct rings for all later
    // platforms even when the requested height interval becomes very small.
    let k = previous + 1;
    while (k < p.stages - p.decks + j && s.node(k).y < f * p.height) k++;
    if (
      k > previous + 1 &&
      Math.abs(s.node(k - 1).y - f * p.height) < Math.abs(s.node(k).y - f * p.height)
    )
      k--;
    previous = k;
    landings.add(k);
  }
  for (let i = 0; i < p.stages; i++) {
    frame(s, i, landings.has(i));
    signal?.throwIfAborted();
  }
  let j = 0;
  for (const k of landings) {
    const id = "gallery" + String(j),
      { radius } = deck(s, k, id);
    platforms.set(k, { id, radius });
    area += Math.PI * radius ** 2;
    j++;
  }
  for (let i = 0; i < p.dishes; i++) relay(s, i, platforms);
  const { radius, upper } = deck(s, p.stages, "crown");
  const roof = lantern(s, upper, radius);
  mast(s, roof);
  if (interactive) rollPosts(s);
  return {
    d: s.d,
    round: s.round,
    entries: [],
    bearings: s.bearings,
    area: area + Math.PI * radius ** 2 * (1 + p.pod * 0.69 ** 2),
  };
}
