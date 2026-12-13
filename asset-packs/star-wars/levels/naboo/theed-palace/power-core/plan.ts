import { passageAttachment, planLevel, matchPassageEndpoint } from "@scenurgy/levels-pack";
import type { LevelIntent, Passage } from "@scenurgy/levels-pack";
import type { HallControls } from "./controls";
import { admitHall } from "./controls";

/** @param c - Physical controls. @returns Ordinary editable Levels inputs. The
 * reservation is the axis-aligned *bounding square* of the shaft at the walk
 * datum. Only this pack renders that room, never a duplicate floor through the pit.
 * The empty service volume below Y=0 is reserved separately by the caller. */
export function hallIntent(c: HallControls): LevelIntent {
  const approach = (id: string, bearing: number, to: string): Passage => ({
    id,
    bearing,
    from: "hall",
    to,
    run: c.corridorLength,
    width: c.portalWidth,
    height: c.portalHeight,
    profile: "square",
    endProfile: c.endProfile,
    endWidth: c.outerWidth,
    endHeight: c.portalHeight,
    turn: bearing < 0 ? c.bend : -c.bend,
    door: "none",
  });
  return {
    seed: c.seed,
    finish: {
      wall: c.wallColor,
      deck: c.deckColor,
      light: c.lightColor,
      accent: c.gridColor,
      windows: 0,
      damage: 0,
      abandonment: 0,
      overhead: 0,
      pipes: 1,
    },
    rooms: [
      {
        id: "hall",
        at: [0, 0, 0],
        shape: "box",
        width: 2 * c.radius,
        depth: 2 * c.radius,
        height: c.height,
      },
      ...["west", "east"].map((id) => ({
        id,
        shape: "round" as const,
        width: 10,
        height: c.portalHeight + 1,
      })),
    ],
    links: [approach("entry", -90, "west"), approach("exit", 90, "east")],
  };
}
/** Compatibility alias for callers using the hall-specific public entry. */
export const matchHallMouth = matchPassageEndpoint;
/** @param overrides - Partial recipe. @returns A reusable layout witness and both
 * fit-checked runs. The external round cells are planning anchors only; they
 * are never materialized as empty placeholders or committed as World facts. */
export function planPowerHall(overrides: Partial<HallControls> = {}) {
  const c = admitHall(overrides),
    intent = hallIntent(c),
    level = planLevel(intent);
  const cell = level.rooms.find((room) => room.id === "hall");
  if (!cell || cell.ports.length !== 2) throw new RangeError("Hall requires both interfaces");
  const spans = cell.ports.map((socket) => {
    const run = level.links.find((link) => link.id === socket.via);
    if (!run) throw new RangeError("Missing Levels sweep");
    return {
      socket,
      run,
      port: passageAttachment("hall", "hall.port." + socket.via, socket),
      end: matchHallMouth(socket, run),
    };
  });
  const startYaw = Math.PI / 2 + Math.PI / c.shaftCount,
    orbitRadius = c.orbit * c.radius;
  const axes = Array.from({ length: c.shaftCount }, (_, i) => {
    const angle = startYaw + (2 * Math.PI * i) / c.shaftCount;
    return { x: orbitRadius * Math.cos(angle), z: orbitRadius * Math.sin(angle) };
  });
  const tiers = Array.from({ length: c.lowerTiers + c.upperTiers + 1 }, (_, i) => i - c.lowerTiers)
    .filter((tier) => tier !== 0)
    .map((tier) => ({
      id: tier > 0 ? "upper" + String(tier) : "lower" + String(-tier),
      y: tier * c.spacing,
    }));
  return { c, intent, level, cell, spans, axes, tiers, startYaw, orbitRadius };
}
export type HallPlan = ReturnType<typeof planPowerHall>;
