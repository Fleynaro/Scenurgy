import {
  matchPassageEndpoint,
  passageAttachment,
  planLevel,
  section,
  type LevelIntent,
} from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { planObservationDeck, type DeckLayout } from "../kit";
import { catwalkEdges } from "./catwalk";
import { resolveQuarters, deckInput, type QuartersControls } from "./controls";

/** @param c - Complete dimensions. @returns A single native Levels reservation
 * at the upper walking level. The reservation is an envelope only; the floor
 * below and the bow are built by the deck provider, not another square room. */
export function quartersIntent(c: QuartersControls): LevelIntent {
  const forward = c.shoulder + c.bowRadius;
  return {
    seed: c.seed,
    finish: {
      wall: c.bulkColor,
      deck: c.rimColor,
      rib: c.bevelColor,
      accent: c.metalColor,
      light: c.lampColor,
      glow: c.glow,
      windows: 0,
      pipes: 1,
      damage: 0,
      abandonment: 0,
    },
    rooms: [
      {
        id: "quarters",
        shape: "box",
        width: 2 * (c.halfWidth + Math.abs(c.portalX)),
        depth: forward - c.aft,
        at: [c.portalX, c.upperHeight, (c.aft + forward) / 2],
        height: c.height - c.upperHeight,
      },
      { id: "peer", shape: "box", width: 9, depth: 8, height: c.portalHeight + 1 },
    ],
    links: [
      {
        id: "arrival",
        from: "quarters",
        to: "peer",
        bearing: -90,
        run: c.corridorLength,
        width: c.portalWidth,
        height: c.portalHeight,
        profile: c.profile,
        endProfile: c.endProfile,
        endWidth: c.outerWidth,
        endHeight: c.portalHeight,
        turn: c.bend,
        door: "none",
      },
    ],
  };
}
/** @param a - First point. @param b - Second point. @param t - Unit station.
 * @returns The same linear section interpolation used by every seal. */
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** @param input - Sparse edits. @returns The shared footprint, deck and exact
 * native passage witness. Keep the rear corners pinned when subdividing each
 * straight side; the curved bow must still match the floor's actual chords. */
export function planGeneralsQuarters(input: Partial<QuartersControls> = {}) {
  const c = resolveQuarters(input);
  const { halfWidth, aft, shoulder, bowRadius, bays, upperHeight, portalWidth, portalX } = c;
  const layout: DeckLayout = {
    halfWidth,
    aft,
    shoulder,
    bowRadius,
    bays,
    upperHeight,
    portalWidth,
    portalX,
    consoleAccess: c.wingConsoles,
    openTreads: true,
    sideWalkEdges: catwalkEdges(c),
  };
  const deck = planObservationDeck(deckInput(c), layout);
  const intent = quartersIntent(c),
    level = planLevel(intent);
  const cell = level.rooms.find((r) => r.id === "quarters"),
    socket = cell?.ports[0],
    run = level.links[0];
  if (!cell || !socket || !run) throw RangeError("Missing upper passage");
  const end = matchPassageEndpoint(socket, run);
  const aperture = section(socket),
    port = passageAttachment("quarters", "quarters.arrival", socket);
  const seam = deck.threshold.pose.position;
  if (Math.hypot(...socket.at.map((v, i) => v - (seam[i] ?? NaN))) > 1e-6)
    throw RangeError("Landing threshold does not match Levels");
  const left = deck.outline[0],
    right = deck.outline[1],
    first = deck.outline[2],
    last = deck.outline.at(-1);
  if (!left || !right || !first || !last) throw RangeError("Open deck polygon");
  const walk: Vec3[] = [];
  for (let i = 0; i < c.sideBays; i++) walk.push(mix(right, first, i / c.sideBays));
  walk.push(...deck.outline.slice(2));
  for (let i = 1; i <= c.sideBays; i++) walk.push(mix(last, left, i / c.sideBays));
  const head = c.height - c.cowl;
  return { c, layout, deck, intent, level, cell, socket, run, end, port, aperture, walk, head };
}
export type QuartersPlan = ReturnType<typeof planGeneralsQuarters>;
