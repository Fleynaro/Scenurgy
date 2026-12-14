import type { XYZ, Instance, Page } from "@scenurgy/generation-pack";
import { PAGE_SIZE } from "@scenurgy/generation-pack/authoring";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { FrameData } from "./gateway";

/** Native coordinates are binary64 until *after* the observer offset. */
export function observer(p: Page) {
  const x = (p.x + 0.5) * PAGE_SIZE,
    z = (p.z + 0.5) * PAGE_SIZE;
  return (v: XYZ) => new Vector3(v.x - x, v.y, v.z - z);
}
export interface Shot {
  readonly name: string;
  readonly eye: Vector3;
  readonly target: Vector3;
  readonly fov: number;
  readonly slice?: number;
}

/** Find semantic anchors in the actual window. No map names, index assumptions
 * or hand-authored placements. A camera cannot create a missing landmark. */
export function viewpoints(
  frame: FrameData,
  center: Vector3,
  size: Vector3,
  floor: number,
): Shot[] {
  const project = observer(frame.center);
  const byDistance = [...frame.instances].sort((a, b) => {
    const dist = (item: Instance) => project(item.at).lengthSquared();
    return dist(a) - dist(b);
  });
  const shots: Shot[] = [];
  const extent = PAGE_SIZE * (frame.radius * 2 + 1);
  const hero = Math.max(10, Math.min(extent * 1.3, Math.max(size.x, size.z)));
  const indoor = frame.map.mode === "interior";
  const add = (name: string, eye: Vector3, target: Vector3, fov = 0.88) => {
    shots.push({ name, eye, target, fov });
  };
  const find = (role: string) => byDistance.find((item) => item.classId === role);
  function aim(
    item: Instance,
    name: string,
    distance: number,
    height: number,
    look: number,
    lift: number,
    offset = 0,
  ) {
    const at = project(item.at);
    const s = Math.sin(item.yaw),
      c = Math.cos(item.yaw);
    add(
      name,
      at.add(new Vector3(s * distance + c * offset, height, c * distance - s * offset)),
      at.add(new Vector3(look * s, lift, look * c)),
      1.04,
    );
  }
  if (indoor) {
    const plane = 4.5 * floor + 1.42;
    const target = new Vector3(center.x, plane - 1, center.z);
    shots.push({
      name: "Floor plan",
      eye: target.add(new Vector3(0, hero * 0.99, hero * 0.16)),
      target,
      slice: plane,
      fov: 1,
    });
    const entry = byDistance.find((i) => i.params?.kind === "entry") ?? find("room");
    if (entry) aim(entry, "Room", 0, 1.6, 6, 1.23);
    const sofa = find("sofa");
    if (sofa) aim(sofa, "Furniture", 2.53, 1.47, 0, 0.62, 0.94);
    const passage = find("corridor");
    if (passage) {
      // The link pivot is at the lower-address endpoint's elevation,
      // not the midpoint of a graded path (rise can also be negative).
      const rise = Number(passage.params?.rise ?? 0);
      const length = Math.max(0.01, Number(passage.params?.length ?? 12));
      const look = Math.min(5, length * 0.45);
      aim(passage, "Passage", 0, 1.55 + rise / 2, look, 1.36 + rise * (0.5 + look / length));
    }
    add("Overhead", center.add(new Vector3(-hero * 0.44, hero * 0.65, hero * 0.62)), center, 1.02);
  } else {
    // Keep the horizon outside the bounded area in the overhead composition.
    const anchor = new Vector3(0, center.y * 0.56, 0);
    add(
      "Aerial",
      anchor.add(
        new Vector3(0.045 * extent, Math.max(0.53 * extent, size.y * 0.79), 0.16 * extent),
      ),
      anchor,
      0.73,
    );
    // Looking into the district along a primary alignment keeps the
    // foreground in a right-of-way, rather than inside a high-rise.
    const crossing = find("interchange");
    const junction = find("junction") ?? find("road") ?? crossing;
    if (junction && size.y > 12) {
      const landmark = crossing ?? junction;
      const rise = size.y;
      aim(landmark, "Skyline", -extent * 0.42, rise * 0.83, extent * 0.1, rise * 0.48, 0);
    }
    if (junction) aim(junction, "Street", 1.8, 1.68, 24, 5.3, 0.39);
    if (crossing) {
      // The lower road runs along +Z. The elevated deck is perpendicular,
      // so a shoulder view sees both levels without hiding under its slab.
      const rise = Number(crossing.params?.rise ?? 6);
      aim(crossing, "Interchange", -32, rise * 2.16, 1, rise * 0.78, 3);
      aim(crossing, "Underpass", -17, 1.75, 3, 3.4, -1.6);
    }
    const bridge = find("bridge");
    if (bridge) aim(bridge, "Bridge", -26, 13, 0, 0, 34);
    const cave = find("cave")?.params;
    if (
      cave &&
      typeof cave.x === "number" &&
      typeof cave.y === "number" &&
      typeof cave.z === "number"
    ) {
      const from = project({ x: cave.x, y: cave.y, z: cave.z });
      const angle = Number(cave.yaw ?? 0);
      const step = (length: number, y: number) =>
        from.add(new Vector3(Math.sin(angle) * length, y, Math.cos(angle) * length));
      add("Cave", step(3, 0.9), step(21, -3.1), 1.02);
      add("Below", step(22, -3.1), step(2, 0.95), 1.06);
    }
    add("Survey", center.add(new Vector3(-hero * 0.52, hero * 0.81, hero * 0.6)), center, 0.94);
  }
  return shots;
}
