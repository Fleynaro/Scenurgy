import {
  checkRoadJoin,
  roadSettings,
  roadPalette,
  roadSection,
  roadPorts,
} from "@scenurgy/routes-pack/roadway";
import { fitsCollectorLane } from "./contracts";
import { kerbWidth } from "./street-profile";

/** One immutable section, shared across every station on the same commissioned
 * route. A strip of the walk width belongs to the edge stone, not to travel. */
export interface CollectorSection {
  /** World X (0) or Z (1) along the two opposite flows. */
  readonly axis: 0 | 1;
  /** Inclusive end stations. A dryEnd grant alone omits the ordinary flush return. */
  readonly first: number;
  readonly last: number;
  /** Half carriageway including the inlaid half stripe; no shoulder. */
  readonly lane: number;
  readonly kerb: number;
  readonly stripe: number;
  /** Shared Routes material swatches; the signed render pass batches these
   * mineral finishes as stone, with no raised or non-solid decal geometry. */
  readonly tints: Readonly<{
    road: number;
    divider: number;
    kerb: number;
    walk: number;
    paint: number;
  }>;
}

/** @param pitch - Canonical station span. @param lane - Per-lane width.
 * @returns The same Routes profile for a straight span or clipped arm. */
export function collectorSettings(pitch: number, lane: number) {
  const walk = pitch / 2 - lane;
  return roadSettings({
    course: "concrete",
    lanes: 2,
    laneWidth: lane,
    shoulder: 0,
    walkLeft: walk,
    walkRight: walk,
    curb: 0,
    edgeLine: 0,
    reflectorPitch: 0,
    doubleLine: 0,
    stripe: 0.12,
    gap: 0,
    crackDensity: 0,
    pavement: 0x62676c,
  });
}

/** @param pitch - Survey station spacing. @param lane - Explicit metres per lane.
 * @param axis - Horizontal collector axis. @param rows - Signed, already checked cross street stations.
 * @returns Exact Routes cross-section, or refusal. Match both road and walking
 * ports of adjacent modules in their local frame, not at large map coordinates.
 * Only once per district; no road generator or asynchronous work in a page read. */
export function collectorSection(
  pitch: number,
  lane: number,
  axis: 0 | 1,
  rows: readonly number[],
): CollectorSection | undefined {
  const first = rows[0],
    last = rows.at(-1);
  if (!fitsCollectorLane(pitch, lane) || first === undefined || last === undefined || last <= first)
    return;
  const walk = pitch / 2 - lane;
  const settings = collectorSettings(pitch, lane);
  const { running, half, width } = roadSection(settings),
    palette = roadPalette(settings);
  if (
    running !== lane ||
    half !== lane ||
    Math.abs(width - pitch) > 4 * Number.EPSILON * pitch ||
    walk - kerbWidth < 1 - 1e-12
  )
    return;
  const heading = axis === 0 ? 90 : 0;
  const end = roadPorts({ length: pitch, heading }, settings).filter((p) => p.id.startsWith("end"));
  const start = roadPorts(
    { length: pitch, heading, origin: axis === 0 ? [pitch, 0, 0] : [0, 0, pitch] },
    settings,
  ).filter((p) => p.id.startsWith("start"));
  if (end.length !== 3 || !checkRoadJoin(end, start).ok) return;
  const { road, divider, kerb, walk: foot, paint } = palette;
  if (!road || !divider || !kerb || !foot || !paint) return;
  return Object.freeze({
    axis,
    first,
    last,
    lane: running,
    kerb: kerbWidth,
    stripe: settings.stripe,
    tints: Object.freeze({
      road: road.color,
      divider: divider.color,
      kerb: kerb.color,
      walk: foot.color,
      paint: paint.color,
    }),
  });
}
