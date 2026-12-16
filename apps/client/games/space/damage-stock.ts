import {
  createGalleryDamageSession,
  type GalleryDamageSession,
  type FractureShard,
} from "@scenurgy/asset-runtime";
import type { GalleryGeometryQuality, GalleryMesh } from "@scenurgy/asset-sdk";
import { buildFlight, retainedFlightDrives, type FlightAsset } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { FlightLod } from "./flight-lod";
import type { LocalView } from "./surface-contact";
import type { SpaceSelection } from "../space-launch";
import { markCapital } from "./breach/plate";
import { witnessAperture, type Aperture } from "./breach/aperture";

type Point = readonly [number, number, number];

/** A local presentation cue, captured at simulation time rather than at worker completion. */
export type Scar = {
  readonly index: number;
  readonly selection: SpaceSelection;
  readonly geometry: GalleryGeometryQuality;
} & (
  | {
      readonly bump: true;
      readonly lod?: FlightLod;
      readonly point: Point;
      readonly outward: Point;
    }
  | { readonly bump: false; readonly ray: LocalView }
);

type Site = { point: Point; normal: Point; part: string };

/** First revision includes stock. Later packets update only changed slots;
 * a zero-index mesh removes a draw without shifting future slot numbers. */
export type CutResult =
  | { status: "miss" | "unavailable" | "static" }
  | { status: "scorch"; site: Site; size: number }
  | {
      status: "cut";
      lod: FlightLod;
      site: Site;
      aperture?: Aperture;
      visibleApertures?: readonly Aperture[];
      drives: ReturnType<typeof retainedFlightDrives>;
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

/** Map only an already-resolved rigid *bump* onto this occurrence's
 * current paint. Thin wedges can be below their envelope, especially along a
 * tower. Prefer the contacted face, then a nearby surface projection.
 * Never edit a distant opposite face through an empty bay. No feedback to
 * the game clock, integrity or controls.
 * @param stock - Latest surviving Models surfaces.
 * @param cue - Position and outward direction in the provider frame.
 * @returns A revision-bound surface sample or nothing over open space. */
function sampleBump(
  stock: GalleryDamageSession,
  { point, outward }: Extract<Scar, { bump: true }>,
) {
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
 * Each remote hull has an independent revision. Occurrence, not profile,
 * identifies stock: the same drawing may be in formation twice. */
export class DamageStock {
  private readonly live = new Map<number, {
    stock: GalleryDamageSession;
    lod: FlightLod;
    capital: boolean;
    holes: Aperture[];
    engines: FlightAsset["engines"];
    exhaustShape?: FlightAsset["exhaustShape"];
  }>();
  private readonly sent = new Set<number>();

  /** @param cue - One serialized remote contact.
   * @returns Draw deltas and a bounded visual subset of released material.
   * All detached stock is already absent from the durable revision. */
  async edit(cue: Scar): Promise<CutResult> {
    const { index, selection } = cue;
    let active = this.live.get(index);
    const requested = cue.bump ? (cue.lod ?? "near") : cue.ray.lod;
    const lod = this.sent.has(index) && active ? active.lod : requested;
    // A previously unmarked occurrence can still change optical detail.
    // Only the first installed cavity pins the surviving stock and its cut history.
    if (!active || active.lod !== lod) {
      const { model, profile, engines, exhaustShape } = await buildFlight(selection.model.slice("star-wars/".length), {
        lod,
        geometry: lod === "far" ? "eco" : cue.geometry,
        damage: true,
        ...(selection.preset !== undefined && { preset: selection.preset }),
        ...(selection.values && { values: selection.values }),
      });
      if (!model.fracture) return { status: "static" };
      active = { stock: createGalleryDamageSession(model), lod,
        capital: profile.lore?.role === "capital", holes: [], engines, exhaustShape };
      this.live.set(index, active);
    }
    const { stock, capital, holes } = active;
    // Re-test the very same segment, not a neighbouring face. A queued
    // cue can arrive after the preceding edit has opened a gap. In that
    // case even the nearest surviving rim must not acquire a mark.
    const site = cue.bump
      ? sampleBump(stock, cue)
      : stock.pick(cue.ray.origin, cue.ray.direction, cue.ray.reach);
    if (!site) return { status: "miss" };
    // This purely optical branch does not set a different hit result,
    // loss value or score. A valid native contact may retain its hull.
    const mark = capital && !cue.bump ? markCapital(holes, stock, site) : undefined;
    const change = mark?.change ??
      (cue.bump ? stock.impact(site, 0.65, 1.15) : stock.impact(site, 0.82, 1.1));
    const local = { point: site.point, normal: site.normal, part: site.part };
    if (mark && change.reason === "restricted")
      return { status: "scorch", site: local, size: change.radius * 0.52 };
    if (!change.changed.length) return { status: "miss" };
    const draws = this.sent.has(index)
      ? change.changed
      : stock.meshes.map((mesh, index) => ({ index, mesh }));
    this.sent.add(index);
    if (capital && cue.bump) {
      const current = holes.flatMap((hole) => {
        const stillOpen = witnessAperture(stock, hole, hole.brush);
        return stillOpen ? [stillOpen] : [];
      });
      holes.splice(0, holes.length, ...current);
    }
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
    return {
      status: "cut",
      lod,
      site: local,
      ...(mark?.aperture && { aperture: mark.aperture }),
      ...(capital && { visibleApertures: [...holes] }),
      draws,
      drives: retainedFlightDrives(stock.meshes, active.engines, active.exhaustShape),
      pieces,
    };
  }
}
