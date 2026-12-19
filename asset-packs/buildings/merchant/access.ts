import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { TradeProfile } from "./profile";

/** Centred collision extent in metres, before world yaw. Roofs never seal a yard. */
export type Bearing = Readonly<{
  /** Local right. */ x: number;
  /** Towards street. */ z: number;
  /** Full transverse span. */ width: number;
  /** Full longitudinal span. */ depth: number;
}>;
/** Front reveal to the closed door leaf, and opening between stone jambs. */
export const reveal = 0.42,
  aperture = 1.6;

/** @param p - Checked local figure.
 * @returns Commercial fixtures seated against the facade, not the lane.
 * Keep a minimum 2 m headroom under a framed awning independently of shutters. */
export function shop(p: TradeProfile) {
  const stall = p.kind === "market-stall";
  const direction = p.doorRight ? 1 : -1;
  const front = p.houseZ + p.houseDepth / 2;
  const door = { x: p.houseX + direction * p.houseWidth * 0.29, z: front };
  const shelf = {
    x: stall ? 0 : p.houseX - direction * p.houseWidth * 0.148,
    z: stall ? p.depth * 0.22 : front + 0.5,
    width: stall ? p.width - 0.6 : Math.min(4.9, p.houseWidth * 0.5),
    depth: stall ? Math.min(0.96, p.depth * 0.36) : 0.84,
  };
  // A lean-to at the back left leaves a clear turning head by the lane.
  const shed = {
    x: p.houseX - 0.22 * p.houseWidth,
    z: -p.depth / 2 + 1.15,
    width: p.houseWidth * 0.51,
    depth: 1.84,
  };
  const cheeks = ([-1, 1] as const).map((side) => {
    const edge = p.houseX + (side * p.houseWidth) / 2;
    const jamb = door.x + (side * aperture) / 2;
    return {
      x: (edge + jamb) / 2,
      z: front - reveal / 2,
      width: Math.abs(edge - jamb),
      depth: reveal,
    };
  });
  const body = {
    x: p.houseX,
    z: p.houseZ - reveal / 2,
    width: p.houseWidth,
    depth: p.houseDepth - reveal,
  };
  // Keep corner uprights outside the independent counter. No centre post.
  const posts = [-1, 1].flatMap((u) =>
    [-1, 1].map((v) => ({
      x: u * (p.width / 2 - 0.2),
      z: v * (p.depth / 2 - 0.2),
      width: 0.1,
      depth: 0.1,
    })),
  );
  return { shelf, door, shed, cheeks, body, posts, front };
}

/** @param p - Resolved immutable stock; accepts the untagged wire representation too.
 * @returns Local pedestrian obstructions and measured approach anchors. These
 * coarse anchors yield to measured interior stock during a walk. Stalls address the counter. */
export function timberAccess(p: GalleryValues) {
  if (
    p.timber !== true ||
    !["market-stall", "merchant-house", "coaching-inn"].includes(String(p.kind))
  )
    return;
  const f = p as TradeProfile;
  const { body, cheeks, shelf, door, posts, shed } = shop(f);
  const blocks: Bearing[] = [];
  if (f.kind === "market-stall") {
    blocks.push(shelf);
    if (f.awning) blocks.push(...posts);
    return { blocks, door: { x: shelf.x, z: shelf.z + shelf.depth / 2 } };
  }
  if (!f.interior)
    blocks.push(body, ...cheeks, {
      x: door.x,
      z: door.z - reveal + 0.045,
      width: aperture,
      depth: 0.09,
    });
  if (f.display) blocks.push(shelf);
  if (f.kind !== "coaching-inn") return { blocks, door };
  if (!f.interior) blocks.push(shed);
  const lane = { x: (f.width - f.laneWidth) / 2, z: 0, width: f.laneWidth, depth: f.depth };
  const court = { x: f.houseX + 0.26 * f.houseWidth, z: (f.yardDepth - f.depth) / 2 };
  return { blocks, door, lane, court };
}
