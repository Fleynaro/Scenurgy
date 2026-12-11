import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { LocalId, QualifiedSymbol, Vec3 } from "@scenurgy/contracts";
import type { LocalPose } from "@scenurgy/asset-sdk";
import type { ChairParameters } from "./parameters";

/** One solid piece and its actual joinery connections in the construction model. */
export interface ChairMember {
  /** Stable stock, part and piece key. */ readonly id: LocalId;
  /** Actual chair part type supplied by the manifest. */ readonly type: QualifiedSymbol;
  /** Rigid pose in the asset frame, with a centred solid. */ readonly pose: LocalPose;
  /** Positive stock dimensions, in metres. */ readonly size: Vec3;
  /** Near LOD rounded edge radius. */ readonly bevel: number;
  /** Whether the member uses upholstered material and density. */ readonly padded: boolean;
  /** Stable structural connections to previously planned solids. */ readonly joins: readonly LocalId[];
  /** Ground contacts are issued only for actual legs. */ readonly foot: boolean;
}

/** @param value - Stable part name. @returns Local identity shared by the recipe. */
export const chairId = (value: string) => parseLocalId(value, "");
/** @param value - Interior metadata name. @returns Qualified pack identity. */
export const interior = (value: string) => parseSymbol("interior:" + value, "");

const straight = [0, 0, 0, 1] as const;

/**
 * @param id - Stable part identity.
 * @param type - Catalog type suffix.
 * @param size - Full stock dimensions.
 * @param position - Asset-local centre point.
 * @param joins - Earlier members joined to this piece.
 * @param bevel - Rounded stock radius.
 * @param options - Optional tilt, padded material and ground demand.
 * @returns A complete deterministic solid in the chair frame.
 */
function member(
  id: LocalId,
  type: string,
  size: Vec3,
  position: Vec3,
  joins: readonly LocalId[],
  bevel: number,
  options: {
    readonly rotation?: LocalPose["rotation"];
    readonly padded?: boolean;
    readonly foot?: boolean;
  } = {},
): ChairMember {
  return {
    id,
    type: interior(type),
    size,
    pose: { position, rotation: options.rotation ?? straight },
    joins,
    bevel,
    padded: options.padded ?? false,
    foot: options.foot ?? false,
  };
}

/**
 * Construct actual geometry-driving solids and semantic joints from the
 * same plan. All lengths are authored in metres, the floor is Y=0, and
 * positive Z faces the user. A rearward tilt is a negative X rotation.
 * @param p - Validated assigned dimensions and style family.
 * @param trim - Reproducibly chosen bevel multiplier in [0.85, 1.15].
 * @returns Stable ordered stock containing the seat, structural frame and chosen upper family.
 */
export function chairStock(p: ChairParameters, trim: number): readonly ChairMember[] {
  const seat = chairId("seat"),
    frontLeft = chairId("frontLeft"),
    frontRight = chairId("frontRight"),
    rearLeft = chairId("rearLeft"),
    rearRight = chairId("rearRight");
  const leftPost = chairId("leftPost"),
    rightPost = chairId("rightPost");
  const padded = p.style === "upholstered",
    padding = padded ? 0.036 : 0;
  const stockThickness = 0.046;
  const stockTop = p.seatHeight - padding,
    stockBottom = stockTop - stockThickness;
  const x = p.width / 2 - p.legWidth / 2 - 0.022,
    z = p.depth / 2 - p.legWidth / 2 - 0.023;
  const footHeight = stockBottom + 0.004;
  const apronHeight = 0.064,
    apronThickness = p.legWidth * 0.65,
    apronY = stockBottom - apronHeight / 2 + 0.003;
  const joinsBelow = 0.006;
  const frame: ChairMember[] = [
    member(
      seat,
      "Seat",
      [p.width, stockThickness, p.depth],
      [0, stockBottom + stockThickness / 2, 0],
      [],
      0.012 * trim,
    ),
  ];
  const legs = [
    { id: frontLeft, x: -x, z },
    { id: frontRight, x, z },
    { id: rearLeft, x: -x, z: -z },
    { id: rearRight, x, z: -z },
  ];
  for (const position of legs) {
    // Extend the leg four millimetres into the seat stock. Rounded edges
    // preserve a central planar contact patch at the exact ground height.
    frame.push(
      member(
        position.id,
        "Leg",
        [p.legWidth, footHeight, p.legWidth],
        [position.x, footHeight / 2, position.z],
        [seat],
        0.0035 * trim,
        { foot: true },
      ),
    );
  }
  frame.push(
    member(
      chairId("frontApron"),
      "Rail",
      [2 * x + joinsBelow, apronHeight, apronThickness],
      [0, apronY, z],
      [frontLeft, frontRight],
      0.005 * trim,
    ),
    member(
      chairId("rearApron"),
      "Rail",
      [2 * x + joinsBelow, apronHeight, apronThickness],
      [0, apronY, -z],
      [rearLeft, rearRight],
      0.005 * trim,
    ),
    member(
      chairId("leftApron"),
      "Rail",
      [apronThickness, apronHeight, 2 * z + joinsBelow],
      [-x, apronY, 0],
      [frontLeft, rearLeft],
      0.005 * trim,
    ),
    member(
      chairId("rightApron"),
      "Rail",
      [apronThickness, apronHeight, 2 * z + joinsBelow],
      [x, apronY, 0],
      [frontRight, rearRight],
      0.005 * trim,
    ),
  );
  const backStart = stockBottom - 0.035;
  const postDepth = p.legWidth * 0.88;
  const backTop = p.seatHeight + p.backHeight - (Math.sin(p.lean) * postDepth) / 2;
  const postHeight = backTop - backStart;
  const slant = Math.tan(p.lean);
  const rear = -z;
  /** @param height - Asset-local height. @returns Centre Z on the tilted back axis. */
  const postZ = (height: number) => rear - (height - backStart) * slant;
  const rotation = [-Math.sin(p.lean / 2), 0, 0, Math.cos(p.lean / 2)] as const;
  const postY = backStart + postHeight / 2;
  const postSize: Vec3 = [p.legWidth, postHeight / Math.cos(p.lean), postDepth];
  frame.push(
    member(leftPost, "Post", postSize, [-x, postY, postZ(postY)], [rearLeft, seat], 0.005 * trim, {
      rotation,
    }),
    member(rightPost, "Post", postSize, [x, postY, postZ(postY)], [rearRight, seat], 0.005 * trim, {
      rotation,
    }),
  );
  if (padded) {
    const panel = chairId("backPanel"),
      height = p.seatHeight + p.backHeight * 0.6,
      panelWidth = 2 * x + p.legWidth * 0.55;
    frame.push(
      member(
        panel,
        "Backrest",
        [panelWidth, p.backHeight * 0.59, 0.038],
        [0, height, postZ(height)],
        [leftPost, rightPost],
        0.011 * trim,
        { rotation },
      ),
    );
    // Quat rotates +Z toward +Y in this convention. Move the pad by the
    // actual normal so padding remains attached under all admitted leans.
    const padOffset = 0.035;
    frame.push(
      member(
        chairId("backPad"),
        "Cushion",
        [panelWidth * 0.94, p.backHeight * 0.53, 0.056],
        [0, height + Math.sin(p.lean) * padOffset, postZ(height) + Math.cos(p.lean) * padOffset],
        [panel],
        0.024 * trim,
        { rotation, padded: true },
      ),
    );
    frame.push(
      member(
        chairId("seatPad"),
        "Cushion",
        [p.width * 0.95, padding + 0.006, p.depth * 0.95],
        [0, stockTop + (padding - 0.006) / 2, 0],
        [seat],
        0.017 * trim,
        { padded: true },
      ),
    );
  } else {
    for (const [name, ratio, height] of [
      ["lowerSlat", 0.32, 0.046],
      ["upperSlat", 0.57, 0.052],
      ["crest", 0.82, 0.071],
    ] as const) {
      const y = p.seatHeight + p.backHeight * ratio;
      frame.push(
        member(
          chairId(name),
          "Backrest",
          [2 * x + p.legWidth * 0.5, height, 0.03],
          [0, y, postZ(y)],
          [leftPost, rightPost],
          0.01 * trim,
          { rotation },
        ),
      );
    }
  }
  return frame;
}
