import type {
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  LocalPose,
  SupportPort,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  appendWalkway,
  appendWalkwayOrbit,
  assertWalkwayJoin,
  type WalkwayJoin,
  type WalkwayPort,
} from "../../../walkway";
import { composePoses } from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import { placeConsole } from "../../../../props/console";
import { localId } from "./identity";
import type { HallDetail } from "./controls";
import type { HallPlan } from "./plan";
import type { HallSurface } from "./surface";

/** Entrance landings reach all the way to the borrowed Levels sweep plane.
 * The entry flare feeds two operator pads; the opposite one only adapts the
 * bridge to its full sleeve width. These are separate datum-to-datum lengths. */
const approach = 3.15,
  departure = 1.8,
  stock = 0.34;
const padX = 5.15,
  padZ = 5.24,
  padRadius = 2.32,
  padStep = 0.018;
/** @param w - Mesh writer. @param entry - -Z operator wall or +Z discharge.
 * @returns Flared hard landing with a flush seam at each end. The trapezoid
 * fits within the first facet before it expands into the wider inner chamber. */
function apron(w: HallSurface, entry: boolean): WalkwayPort {
  const { c, lod } = w,
    sign = entry ? 1 : -1,
    id = entry ? "entry.apron" : "exit.apron";
  const z = -sign * c.radius,
    last = entry ? approach : departure;
  const half = c.radius * Math.tan(Math.PI / 16),
    outer = entry && c.consoles ? 7.05 : Math.max(half * 0.73, c.portalWidth / 2);
  const edge = (s: number, t: number, y: number): Vec3 => [
    sign * s * (half + (outer - half) * t),
    y,
    z + sign * t * last,
  ];
  const a = edge(-1, 0, 0),
    b = edge(-1, 1, 0),
    d = edge(1, 1, 0),
    e = edge(1, 0, 0);
  const A = edge(-1, 0, -stock),
    B = edge(-1, 1, -stock),
    D = edge(1, 1, -stock),
    E = edge(1, 0, -stock);
  w.face(id, "deck", a, b, d, e, true);
  w.face(id + ".keel", "seam", A, E, D, B, true);
  w.face(id + ".rim", "seam", a, A, B, b, true);
  // The bridge owns its own end cap. Split the fascia at both actual
  // corners rather than leaving coincident caps under the busy junction.
  const limit = c.bridgeWidth / (2 * outer),
    u = edge(-limit, 1, 0),
    v = edge(limit, 1, 0);
  w.face(id + ".rim", "seam", b, B, edge(-limit, 1, -stock), u, true);
  w.face(id + ".rim", "seam", v, edge(limit, 1, -stock), D, d, true);
  w.face(id + ".rim", "seam", d, D, E, e, true);
  w.face(id + ".rim", "seam", e, E, A, a, true);
  if (lod !== 2) {
    for (let row = 0; row < 3; row++)
      for (let column = 0; column < 8; column++) {
        const s0 = column / 4 - 0.994,
          s1 = s0 + 0.238,
          t0 = (row + 0.02) / 3,
          t1 = (row + 0.975) / 3;
        w.face(
          id + ".tile." + String(row) + "." + String(column),
          "panel",
          edge(s0, t0, 0.003),
          edge(s0, t1, 0.003),
          edge(s1, t1, 0.003),
          edge(s1, t0, 0.003),
        );
      }
    for (const side of [-1, 1])
      for (let j = 0; j < 4; j++) {
        const x = side * (c.bridgeWidth / 2 + 0.35 + j * 0.46);
        if (Math.abs(x) > outer - 0.18) continue;
        w.box(
          id + ".light." + String(side) + "." + String(j),
          "pearl",
          [x, 0.005, z + sign * (last - 0.12)],
          [0.26, 0.006, 0.053],
        );
      }
  }
  // Report outward +X at the centre of the split. The hall owns the
  // placement frame; +/-Z differ by a half-turn about vertical.
  const spin = (-sign * Math.PI) / 4;
  return {
    id: localId("hall." + id + ".port"),
    part: localId("hall"),
    contract: parseSymbol("star-wars:walkway.join", ""),
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose: { position: edge(0, 1, 0), rotation: [0, Math.sin(spin), 0, Math.cos(spin)] },
    width: Math.abs(v[0] - u[0]),
    thickness: stock,
    inset: 0,
  };
}
/** @param id - Prefix of the actual supporting disc. @param hand - Mirrored
 * side in assembly X. @param c - Accepted placement controls. @param x - Pad
 * centre X. @param z - Pad centre Z. @returns A stable target even without
 * a console installed. The platform root is in the hall's metre frame.
 * Console convention uses +Z for the operator, not +X like a deck edge. */
function consoleSeat(id: string, hand: number, c: HallPlan["c"], x: number, z: number) {
  const yaw = Math.PI + (hand * c.deskAngle * Math.PI) / 180;
  const at: Vec3 = [x + hand * 0.21, padStep, z + c.deskOffset];
  const target: AttachmentPort = {
    id: localId(id + ".pad.deck"),
    part: localId(id + ".pad"),
    contract: parseSymbol("star-wars:console.deckMount", ""),
    version: 1,
    required: true,
    tolerance: 0.001,
    pose: { position: at, rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
  };
  return { target, origin: [x, padStep, z] as Vec3, placement: { id: id + ".desk", at, yaw } };
}
/** @param meshes - Draw destination. @param lod - One visual level.
 * @param seat - Measured boot plane in the pad frame. @returns The desk and
 * its actual shoe load points. Resolve each part-local socket through the
 * provider's parent graph; do not mistake the desk centre for a load point.
 * The polygon's inscribed radius excludes every scallop in its tread edge. */
function install(meshes: GalleryMesh[], lod: HallDetail, seat: ReturnType<typeof consoleSeat>) {
  const desk = placeConsole(meshes, lod, seat.placement);
  const { target, origin } = seat;
  const fixed = composePoses(desk.deckPose, desk.mount.pose);
  if (
    desk.mount.contract !== target.contract ||
    desk.mount.version !== target.version ||
    fixed.position.some(
      (x, i) => Math.abs(x - (target.pose.position[i] ?? Infinity)) > target.tolerance,
    ) ||
    fixed.rotation.some((x, i) => Math.abs(x - (target.pose.rotation[i] ?? Infinity)) > 1e-6)
  )
    throw new RangeError("Invalid command desk mount");
  const poses = new Map<string, LocalPose>();
  for (const p of desk.construction.parts) {
    const parent = p.parent === undefined ? desk.deckPose : poses.get(p.parent);
    if (!parent) throw new RangeError("Console part is missing its parent");
    poses.set(p.id, composePoses(parent, p.pose));
  }
  const bearings = desk.construction.supports.map((shoe, i): SupportPort => {
    const support = poses.get(shoe.part);
    if (!support) throw new RangeError("Invalid shoe");
    const pose = composePoses(support, shoe.pose),
      [x, y, z] = pose.position;
    if (
      shoe.mode !== "requiresSupport" ||
      shoe.contract !== target.contract ||
      shoe.version !== target.version ||
      Math.abs(y - origin[1]) > target.tolerance ||
      Math.hypot(x - origin[0], z - origin[2]) > padRadius * Math.cos(Math.PI / 64)
    )
      throw new RangeError("Console foot is not on the platform");
    return {
      ...shoe,
      id: localId(target.id + ".bearing." + String(i)),
      part: target.part,
      mode: "supports",
      pose,
    };
  });
  return { desk, bearings, prefix: seat.placement.id + "." };
}
/** @param w - Mesh owner. @param plan - Admitted deck and shaft centres.
 * @returns Independent walkway occurrence meshes, physical faces and optional
 * operator transforms. The through route is never covered with a full floor.
 * Marking pitch is in metres; counting by radius alone distorts the spacing. */
export function decks(w: HallSurface, plan: HallPlan) {
  const { c, tiers, axes, orbitRadius, startYaw } = plan,
    { lod } = w;
  const meshes: GalleryMesh[] = [],
    contacts: Float32Array[] = [];
  const consoles: ReturnType<typeof install>[] = [];
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [];
  // Keep the walkway provider's exact part frames and appearance records.
  // Reconstructing them from text labels would lose the true cut ownership.
  function add(module: {
    parts: readonly AssetPart[];
    slots: readonly SurfaceSlot[];
    contact: Float32Array;
  }) {
    parts.push(...module.parts);
    slots.push(...module.slots);
    contacts.push(module.contact);
  }
  const consoleMounts: AttachmentPort[] = [],
    deckJoins: WalkwayJoin[] = [];
  const colors = {
    deckColor: c.deckColor,
    lightColor: c.lightColor,
    gridColor: c.gridColor,
    edgeColor: c.lightColor,
  };
  w.section = "hall.landings";
  const landings = [apron(w, true), apron(w, false)];
  const bridge = appendWalkway(meshes, lod, {
    ...colors,
    id: "bridge",
    shape: "span",
    stripePattern: "grid",
    pitch: 1.7,
    stroke: 0.026,
    x: 0,
    y: 0,
    z: -c.radius + approach,
    yaw: Math.PI / 2,
    length: c.radius * 2 - approach - departure,
    width: c.bridgeWidth,
    thickness: stock,
    bevel: 0,
  });
  add(bridge);
  for (const [i, landing] of landings.entries()) {
    const end = bridge.ports[i];
    if (!end) throw new RangeError("Missing bridge seam");
    assertWalkwayJoin(landing, end);
  }
  for (const { id, y } of tiers) {
    const tier = appendWalkwayOrbit(meshes, lod, {
      ...colors,
      id,
      x: 0,
      y,
      z: 0,
      orbitRadius,
      startYaw,
      count: axes.length,
      ringRadius: c.ringRadius,
      ringWidth: c.ringWidth,
      linkWidth: c.linkWidth,
      stripePattern: "bars",
      pitch: 1.25,
      duty: 0.55,
      spread: 0.66,
      thickness: 0.24,
    });
    add(tier);
    deckJoins.push(...tier.joins);
    // Anchor each ring to the nearest wall facet *under* the walking plane.
    // Compute radial intersection with a regular 16-gon (apothem / cos δ),
    // not the circumradius: a common support length would float or protrude.
    for (const [i, axis] of axes.entries()) {
      const a = Math.atan2(axis.z, axis.x),
        sector = Math.PI / 8;
      const end = c.radius / Math.cos(a - Math.round(a / sector) * sector);
      const start = orbitRadius + c.ringRadius,
        mid = (start + end) / 2;
      w.box(
        id + ".girder." + String(i),
        "rib",
        [mid * Math.cos(a), y - 0.38, mid * Math.sin(a)],
        [end - start, 0.31, 0.37],
        a,
        true,
      );
      if (lod === 0)
        w.box(
          id + ".web." + String(i),
          "navy",
          [mid * Math.cos(a), y - 0.61, mid * Math.sin(a)],
          [end - start, 0.155, 0.123],
          a,
        );
    }
  }
  if (c.consoles)
    for (const hand of [-1, 1]) {
      const x = hand * padX,
        z = -c.radius + padZ,
        id = hand > 0 ? "right" : "left";
      add(
        appendWalkway(meshes, lod, {
          ...colors,
          id: id + ".pad",
          shape: "pad",
          x,
          y: padStep,
          z,
          yaw: 0,
          width: 1.5,
          radius: padRadius,
          thickness: 0.32,
          stripePattern: "edge",
          dashDuty: 0.52,
          pitch: 1.18,
        }),
      );
      // An 18 mm raised disc bridges the chord of the apron without coplanar
      // z-fighting. Its 0.23 m overlap gives a ~2 m wide unobstructed entry.
      w.box(id + ".beam", "rib", [x, -0.52, z - 1.71], [0.52, 0.45, 3.6], 0, true);
      w.tube(id + ".seat", "seam", x, z, -0.86, -0.31, 0.67, 16, true, true);
      // Desks stand toward the void, facing the approaching observer. Their
      // feet and conservative support hull remain inside the circular edge.
      const seat = consoleSeat(id, hand, c, x, z);
      consoleMounts.push(seat.target);
      if (c.desks) {
        const installed = install(meshes, lod, seat);
        consoles.push(installed);
        contacts.push(installed.desk.contact);
      }
    }
  return {
    meshes,
    contacts,
    parts,
    slots,
    consoles,
    consoleMounts,
    landings,
    bridgePorts: bridge.ports,
    deckJoins,
  };
}
