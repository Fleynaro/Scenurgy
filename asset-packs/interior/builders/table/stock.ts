import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { LocalId, QualifiedSymbol, Vec3 } from "@scenurgy/contracts";
import type { TableParameters } from "./parameters";

/** One solid stock member and its interfaces in the tabletop coordinate frame. */
export interface TableMember {
  /** Local key shared by semantic, optical, collision and fracture records. */ readonly id: LocalId;
  /** Actual registered semantic part type. */ readonly type: QualifiedSymbol;
  /** XYZ center in asset-local metres. */ readonly center: Vec3;
  /** Full stock dimensions in metres. */ readonly size: Vec3;
  /** Rounded edge radius of the finest representation. */ readonly bevel: number;
  /** Stable local stock members that share real joinery volume. */ readonly joins: readonly LocalId[];
  /** Whether this timber has its own required floor interface. */ readonly ground: boolean;
}

/** @param key - Permanent local part or interface name. @returns A validated key. */
export const tableId = (key: string) => parseLocalId(key, "");

/** @param name - Interior vocabulary suffix. @returns A qualified semantic identity. */
export const interiorSymbol = (name: string) => parseSymbol("interior:" + name, "");

const top = tableId("top");

/**
 * @param key - Stable local member name. @param type - Registered part type suffix.
 * @param size - Full XYZ dimensions, in metres. @param center - Asset-local centre, in metres.
 * @param bevel - Rounded edge radius for the visible reference level.
 * @param joins - Assembly edges to other members with positive overlap.
 * @param ground - Whether to expose a floor support requirement.
 * @returns Real stock awaiting material and contact binding.
 */
function stock(
  key: LocalId,
  type: string,
  size: Vec3,
  center: Vec3,
  bevel: number,
  joins: readonly LocalId[],
  ground = false,
): TableMember {
  return { id: key, type: interiorSymbol(type), center, size, bevel, joins, ground };
}

/**
 * Generate the two coherent frame families around one invariant tabletop.
 * The asset occupies right-handed XYZ metres. Y=0 is the floor, positive
 * Z is the front and positive X points to the right.
 * @param parameters - Assigned finish, dimensions and topology.
 * @param trim - Deterministic bounded edge treatment multiplier.
 * @returns Stable ordered list of actual bodies and structural joins.
 */
export function tableStock(parameters: TableParameters, trim: number): readonly TableMember[] {
  const { width, depth, surfaceHeight, topThickness, stockWidth } = parameters;
  const underside = surfaceHeight - topThickness;
  const slab = stock(
    top,
    "Tabletop",
    [width, topThickness, depth],
    [0, underside + topThickness / 2, 0],
    topThickness * 0.23 * trim,
    [],
  );
  return [
    slab,
    ...(parameters.style === "apron"
      ? apronFrame(width, depth, underside, stockWidth, trim)
      : trestleFrame(width, depth, underside, stockWidth, trim)),
  ];
}

/**
 * @param width - Tabletop length across X. @param depth - Spacing across Z.
 * @param underside - Slab's lower Y face in metres. @param timber - Square stock width in metres.
 * @param trim - Bounded reference bevel multiplier.
 * @returns Four feet and four actual apron rails connected to the slab.
 */
function apronFrame(
  width: number,
  depth: number,
  underside: number,
  timber: number,
  trim: number,
): readonly TableMember[] {
  const x = width / 2 - (0.054 + timber / 2);
  const z = depth / 2 - (0.045 + timber / 2);
  const legs = [
    { id: tableId("frontLeft"), x: -x, z },
    { id: tableId("frontRight"), x, z },
    { id: tableId("rearLeft"), x: -x, z: -z },
    { id: tableId("rearRight"), x, z: -z },
  ];
  // The members overlap by at least this amount before beveling. The
  // small rail bevel keeps a solid center patch at the butt joins.
  const sink = 0.008;
  const legHeight = underside + 0.004;
  const railDepth = timber * 0.52;
  const railHeight = 0.073;
  const railY = underside + 0.004 - railHeight / 2;
  const [fl, fr, rl, rr] = legs.map((leg) => leg.id);
  if (fl === undefined || fr === undefined || rl === undefined || rr === undefined)
    throw new Error("Incomplete apron leg layout");
  return [
    ...legs.map((leg) =>
      stock(
        leg.id,
        "Leg",
        [timber, legHeight, timber],
        [leg.x, legHeight / 2, leg.z],
        0.006 * trim,
        [top],
        true,
      ),
    ),
    stock(
      tableId("frontApron"),
      "Rail",
      [2 * x - timber + 2 * sink, railHeight, railDepth],
      [0, railY, z],
      0.003 * trim,
      [fl, fr],
    ),
    stock(
      tableId("rearApron"),
      "Rail",
      [2 * x - timber + 2 * sink, railHeight, railDepth],
      [0, railY, -z],
      0.003 * trim,
      [rl, rr],
    ),
    stock(
      tableId("leftApron"),
      "Rail",
      [railDepth, railHeight, 2 * z - timber + 2 * sink],
      [-x, railY, 0],
      0.003 * trim,
      [fl, rl],
    ),
    stock(
      tableId("rightApron"),
      "Rail",
      [railDepth, railHeight, 2 * z - timber + 2 * sink],
      [x, railY, 0],
      0.003 * trim,
      [fr, rr],
    ),
  ];
}

/**
 * @param width - Tabletop length across X. @param depth - Tabletop depth along Z.
 * @param underside - Lower face of the slab in metres. @param timber - Main upright stock width.
 * @param trim - Bounded reference bevel multiplier.
 * @returns Two joined trestles and their continuous longitudinal stretcher.
 */
function trestleFrame(
  width: number,
  depth: number,
  underside: number,
  timber: number,
  trim: number,
): readonly TableMember[] {
  const railsX = width * 0.34;
  const footH = timber * 0.84;
  const cleatH = timber * 0.71;
  const sink = 0.007;
  const postBottom = footH - sink;
  const postTop = underside - cleatH + 0.004 + sink;
  const members: TableMember[] = [];
  const posts = [tableId("leftUpright"), tableId("rightUpright")] as const;
  for (const [side, x, post] of [
    ["left", -railsX, posts[0]],
    ["right", railsX, posts[1]],
  ] as const) {
    const foot = tableId(side + "Foot");
    const cleat = tableId(side + "Cleat");
    members.push(
      stock(
        foot,
        "TrestleFoot",
        [timber * 1.42, footH, depth * 0.88],
        [x, footH / 2, 0],
        0.009 * trim,
        [],
        true,
      ),
      stock(
        post,
        "Post",
        [timber, postTop - postBottom, timber * 1.16],
        [x, (postBottom + postTop) / 2, 0],
        0.005 * trim,
        [foot],
      ),
      stock(
        cleat,
        "Rail",
        [timber * 1.38, cleatH, depth * 0.8],
        [x, underside + 0.004 - cleatH / 2, 0],
        0.005 * trim,
        [top, post],
      ),
    );
  }
  // A low stretcher joins the two upright planes without filling the
  // open sides. Placing it just above the foot leaves under-table space.
  members.push(
    stock(
      tableId("stretcher"),
      "Rail",
      [2 * railsX - timber + 2 * sink, timber * 0.72, timber * 0.76],
      [0, footH + 0.15, 0],
      0.004 * trim,
      posts,
    ),
  );
  return members;
}
