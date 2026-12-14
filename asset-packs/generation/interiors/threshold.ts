import type { Socket } from "@scenurgy/levels-pack";
import { profile } from "./finish";
import { cut, distance, points, rectangle, type Chamber } from "./geometry";
import type { Connections } from "./passages";

/** @param graph - Finished passages and fixed portals. An unspecified
 * entrance prefers a wide unoccupied outer wall. Never replace an authored
 * opening or put a vestibule against the next storey's stair enclosure. */
export function inferThreshold(graph: Connections) {
  if (graph.rooms.some((r) => r.markers.some((m) => m.role === "entry"))) return;
  const edges = graph.rooms.flatMap((room) => {
    const ring = points(room.cell.outline);
    return ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (!b) return [];
      return [{ room, a, b, length: distance(a, b) }];
    });
  });
  const rank = (r: Chamber) =>
    Math.abs(r.floor) + (r.kind === "exit" ? 1 : 0) + (r.pins.length ? 1 : 0);
  for (const { room, a, b, length } of edges.sort(
    (a, b) => rank(a.room) - rank(b.room) || b.length - a.length,
  )) {
    const width = Math.min(2.6, length - 0.48);
    if (width < 1.8) continue;
    const { cell } = room;
    const p = { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 };
    if (room.pins.some((pin) => distance(pin.at, p) < 3)) continue;
    const yaw = Math.atan2(b.z - a.z, b.x - a.x) - Math.PI / 2;
    const height = Math.min(2.7, cell.height - 0.32);
    const port: Socket = {
      at: [p.x, cell.at[1], p.z],
      yaw,
      height,
      width,
      via: "entry" + String(cell.ports.length),
      profile: profile(room.context, room.kind === "cave"),
    };
    const fitted = cut(cell, port);
    if (!fitted) continue;
    const outside = { x: p.x + Math.cos(yaw), z: p.z + Math.sin(yaw) };
    if (
      !graph.available({
        ...cell,
        height,
        outline: rectangle(outside, Math.PI / 2 - yaw, width + 0.25, 2),
      })
    )
      continue;
    room.cell = fitted;
    room.markers.push({
      id: "~auto:entrance",
      kind: "point",
      role: "entry",
      at: p,
      yaw: -Math.PI / 2 - yaw,
    });
    return;
  }
}
