import {
  planLevel,
  passageAttachment,
  matchPassageEndpoint,
  type LevelIntent,
} from "@scenurgy/levels-pack";
import { resolveInterior, type InteriorControls } from "./controls";

/** @param c - Admitted dimensions. @param upper - The upper landing is an
 * independent level chart, not a second mouth sharing a ground socket.
 * @returns A regular Levels document. External planning cells reserve space
 * only; the architecture never bakes a remote room or seals its aperture. */
export function palaceIntent(c: InteriorControls, upper = false): LevelIntent {
  const y = upper ? c.stairRise : 0,
    id = upper ? "landing" : "palace";
  const ends = upper ? ["upper"] : c.rearExit ? ["entry", "return"] : ["entry"];
  return {
    seed: c.seed,
    finish: {
      deck: c.floorColor,
      wall: c.wallColor,
      accent: c.shaftColor,
      windows: 0,
      ribs: 0.45,
      overhead: 0,
      pipes: 0,
      damage: 0,
      abandonment: 0,
    },
    rooms: [
      {
        id,
        at: [0, y, 0],
        shape: "box",
        width: c.width,
        depth: c.depth,
        height: c.height + c.crown - y,
      },
      ...ends.map((e) => ({
        id: e + "Peer",
        shape: "box" as const,
        width: 10,
        depth: 8,
        height: c.portalHeight + 1,
      })),
    ],
    links: ends.map((e) => ({
      from: id,
      to: e + "Peer",
      id: e,
      bearing: e === "entry" ? -90 : 90,
      run: c.linkLength,
      width: c.portalWidth,
      height: c.portalHeight,
      turn: e === "entry" ? c.returnTurn : 0,
      profile: "square",
      door: "none",
    })),
  };
}
/** @param input - Sparse requirements. @returns Every measured aperture and its
 * independently usable Levels sweep. Entry faces -Z and returns face +Z. */
export function planPalaceInterior(input: Partial<InteriorControls> = {}) {
  const c = resolveInterior(input);
  const levels = (c.stairs && c.upperExit ? [false, true] : [false]).map((upper) => {
    const intent = palaceIntent(c, upper),
      level = planLevel(intent);
    const cell = level.rooms.find((r) => r.id === (upper ? "landing" : "palace"));
    if (!cell || cell.ports.length !== intent.links?.length)
      throw RangeError("Missing matching Levels aperture");
    return { intent, level, cell };
  });
  const mouths = levels.flatMap(({ cell, level }) =>
    cell.ports.map((socket) => {
      const run = level.links.find((r) => r.id === socket.via);
      if (!run) throw RangeError("Unbound opening");
      return {
        socket,
        run,
        end: matchPassageEndpoint(socket, run),
        port: passageAttachment("palace", "palace.port." + socket.via, socket),
      };
    }),
  );
  return { c, levels, mouths };
}
export type PalacePlan = ReturnType<typeof planPalaceInterior>;
