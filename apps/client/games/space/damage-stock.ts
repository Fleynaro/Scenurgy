import {
  createGalleryDamageSession,
  type GalleryDamageSession,
  type FractureShard,
} from "@scenurgy/asset-runtime";
import type { GalleryGeometryQuality, GalleryMesh } from "@scenurgy/asset-sdk";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { SpaceSelection } from "../space-launch";

type Point = readonly [number, number, number];

/** A local presentation cue, captured at simulation time rather than at worker completion. */
export interface Scar {
  readonly index: number;
  readonly selection: SpaceSelection;
  readonly geometry: GalleryGeometryQuality;
  readonly point: Point;
  readonly outward: Point;
  readonly bump: boolean;
}

/** First revision includes stock. Later packets update only changed slots;
 * a zero-index mesh removes a draw without shifting future slot numbers. */
export type CutResult =
  | { status: "miss" | "unavailable" }
  | {
      status: "cut";
      draws: readonly { index: number; mesh: GalleryMesh }[];
      pieces: readonly FractureShard[];
    };

const axes: readonly Point[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  // An outer corner of a broad box can miss all six straight projections,
  // e.g. the shoulder of a tapered carrier with a raised upper deck.
  [1, 1, 0],
  [1, -1, 0],
  [-1, 1, 0],
  [-1, -1, 0],
  [0, 1, 1],
  [0, 1, -1],
  [0, -1, 1],
  [0, -1, -1],
  [1, 0, 1],
  [1, 0, -1],
  [-1, 0, 1],
  [-1, 0, -1],
];

/** Map an already-confirmed, coarse *game* contact onto this occurrence's
 * current paint. Thin wedges can be below their envelope, especially along a
 * tower. Prefer the contacted face, then a nearby surface projection.
 * Never edit a distant opposite face through an empty bay. No feedback to
 * the game clock, integrity or controls.
 * @param stock - Latest surviving Models surfaces.
 * @param cue - Position and outward direction in the provider frame.
 * @returns A revision-bound surface sample or nothing over open space. */
function sample(stock: GalleryDamageSession, { point, outward }: Scar) {
  const pad = stock.scale * 0.025;
  const from: Point = [
    point[0] + outward[0] * pad,
    point[1] + outward[1] * pad,
    point[2] + outward[2] * pad,
  ];
  const along = stock.pick(from, [-outward[0], -outward[1], -outward[2]], pad + stock.scale * 0.16);
  if (along) return along;
  let closest;
  for (const axis of axes) {
    const found = stock.pick(point, axis, closest?.distance ?? stock.scale * 0.12);
    if (found) closest = found;
  }
  return closest;
}

/** Single-owner edit history in one worker per game, never one per click.
 * Admission limits the game to two remote hulls. Occurrence, not profile,
 * identifies stock: the same drawing may be in formation twice. */
export class DamageStock {
  private readonly live = new Map<number, GalleryDamageSession>();
  private readonly sent = new Set<number>();

  /** @param cue - One serialized remote contact.
   * @returns Draw deltas and a bounded visual subset of released material.
   * All detached stock is already absent from the durable revision. */
  async edit(cue: Scar): Promise<CutResult> {
    const { index, selection } = cue;
    let stock = this.live.get(index);
    if (!stock) {
      const { model } = await buildFlight(selection.model.slice("star-wars/".length), {
        lod: "near",
        geometry: cue.geometry,
        damage: true,
        ...(selection.preset !== undefined && { preset: selection.preset }),
        ...(selection.values && { values: selection.values }),
      });
      if (!model.fracture) return { status: "unavailable" };
      stock = createGalleryDamageSession(model);
      this.live.set(index, stock);
    }
    const site = sample(stock, cue);
    if (!site) return { status: "miss" };
    // Keep these abstract presentation presets independent of health loss.
    // Both paths use the builder's actual lining, support and material chart.
    const change = cue.bump ? stock.impact(site, 0.65, 1.15) : stock.impact(site, 0.82, 1.1);
    if (!change.changed.length) return { status: "miss" };
    const draws = this.sent.has(index)
      ? change.changed
      : stock.meshes.map((mesh, index) => ({ index, mesh }));
    this.sent.add(index);
    const pieces: FractureShard[] = [];
    for (const section of change.detached ?? []) {
      // Only render whole released groups with shared angular motion. Large
      // sections still leave the hull but must not exhaust the frame budget.
      if (
        section.meshes.length + pieces.length > 8 ||
        section.meshes.some((m) => m.indices.length > 12000)
      )
        continue;
      for (const mesh of section.meshes)
        if (mesh.indices.length)
          pieces.push({
            mesh,
            position: section.position,
            velocity: section.velocity,
            spin: section.spin,
            lifetime: 4,
          });
    }
    pieces.push(...change.debris.slice(0, 12 - pieces.length));
    return { status: "cut", draws, pieces };
  }
}
