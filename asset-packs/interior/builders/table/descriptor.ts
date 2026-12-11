import { canonicalHash, ContractFault } from "@scenurgy/contracts";
import type { LocalId } from "@scenurgy/contracts";
import type {
  AssetConstruction,
  AssetLod,
  AttachmentPort,
  LocalPose,
  SupportPort,
} from "@scenurgy/asset-sdk";
import { beveledBoxVolume, measureBeveledBoxCost } from "@scenurgy/base-pack";
import type { BeveledBoxInput } from "@scenurgy/base-pack";
import { interiorSymbol, tableId } from "./stock";
import type { TableMember } from "./stock";
import type { TableParameters } from "./parameters";

/** Identity orientation shared by the axis-aligned joinery and its ports. */
const upright = [0, 0, 0, 1] as const;
const identity = { position: [0, 0, 0], rotation: upright } as const satisfies LocalPose;

/** @param member - Original stock piece. @returns The stable visible material slot key. */
const finish = (member: TableMember) => tableId(member.id + ".finish");

/** @param member - Original stock piece. @returns The prepared cut surface slot. */
const cut = (member: TableMember) => tableId(member.id + ".cap");

/** @param member - Grounded stock piece. @returns Its stable load-transfer interface. */
const ground = (member: TableMember) => tableId(member.id + ".ground");

/**
 * @param member - Stock from the immutable construction algorithm.
 * @param level - Finest (0) or sharp coarse (1) representation.
 * @returns Exact mesh build inputs with unchanged pose and material identity.
 */
export function tableBatch(member: TableMember, level: number): BeveledBoxInput {
  return {
    id: tableId(member.id + ".mesh"),
    slot: finish(member),
    size: member.size,
    radius: level === 0 ? member.bevel : 0,
    steps: level === 0 ? 3 : 1,
    pose: { position: member.center, rotation: upright },
    materialScale: 0.65,
  };
}

/**
 * @param stock - Complete stable stock list.
 * @param ports - Keys guaranteed across render representations.
 * @returns Per-level cost bounds for the actual table meshes.
 */
function levels(stock: readonly TableMember[], ports: readonly LocalId[]): readonly AssetLod[] {
  const exactParts = stock.map((member) => member.id);
  return [0, 1].map((level) => {
    let maxTriangles = 0,
      maxBytes = 0,
      deviation = 0;
    for (const member of stock) {
      const cost = measureBeveledBoxCost(tableBatch(member, level));
      maxTriangles += cost.triangles;
      maxBytes += cost.bytes;
      // The diagonal excess from a rounded corner to a sharp box corner
      // is (sqrt(3)-1) radii. Radius is a conservative local error bound.
      deviation = level === 0 ? 0 : Math.max(deviation, member.bevel);
    }
    return { level, deviation, maxBytes, maxTriangles, exactParts, ports };
  });
}

/**
 * Compute a rated game-mechanics load at the central support port. Model
 * the continuous slab as a simply supported beam in X, use the narrowest
 * support patch along Z as contributing width, and deduct the effective
 * strip's own weight. The material values are conservative simulated wood inputs,
 * while the gameplay placement solver still checks contact and load sharing.
 * @param stock - Real assembly, including four legs or two trestle feet.
 * @param slabMass - Rounded slab's own mass in kilograms.
 * @returns Positive static port capacity in newtons within the declared family domains.
 */
function centralLoad(stock: readonly TableMember[], slabMass: number): number {
  const slab = stock[0];
  if (slab === undefined) throw new Error("Missing tabletop mass reference");
  const bearing = stock.filter((item) => item.joins.includes(slab.id));
  const centers = bearing.map((item) => item.center[0]);
  const span = Math.max(...centers) - Math.min(...centers);
  // Reduce the rectangle to the planar support core. For a center point
  // load the ideal simply-supported moment is F L/4 and deflection is
  // F L³/(48 E I). Both checks use an effective strip across the slab.
  const breadth = Math.min(...bearing.map((item) => item.size[2] - 2 * item.bevel));
  // This interior strip lies on the flat face between the edge bevels.
  // Its cross section retains the full slab thickness.
  const depth = slab.size[1];
  const section = (breadth * depth ** 2) / 6;
  const inertia = (breadth * depth ** 3) / 12;
  const bending = (4 * 5_000_000 * section) / span;
  const deflection = (48 * 8_000_000_000 * inertia) / (360 * span ** 2);
  // Use the smallest remaining horizontal timber section in the frame.
  // The wider cleat at the top cannot improve the smallest joint rating.
  const bearingArea = Math.min(
    ...stock
      .slice(1)
      .map((part) => (part.size[0] - 2 * part.bevel) * (part.size[2] - 2 * part.bevel)),
  );
  const jointBearing = bearingArea * 350_000;
  // The center deflection of a uniform load equals 5/8 of the center
  // point-load deflection at equal total force. Use that larger penalty
  // for both bending and deflection, without crediting the overhang.
  const deadWeight = ((5 / 8) * slabMass * 9.80665 * breadth) / slab.size[2];
  const available = Math.min(bending, deflection, jointBearing) - deadWeight;
  if (!Number.isFinite(available) || available <= 0)
    throw new ContractFault(
      "InvalidAsset",
      "/table/support",
      "No positive tabletop load under the declared stock model",
    );
  return available;
}

/**
 * Attach construction contracts to the exact stock geometry. No materials
 * or colliders are activated here. The conservative collider boxes are
 * individual solids, preserving all open space around and under the top.
 * @param stock - Top slab followed by its deterministic support structure.
 * @param parameters - Approved dimensions and physical wood treatment.
 * @returns Stable part, support, optics, material, collider, LOD and fracture records.
 */
export async function prepareTableConstruction(
  stock: readonly TableMember[],
  parameters: TableParameters,
): Promise<AssetConstruction> {
  const top = stock[0];
  if (top === undefined || top.id !== tableId("top")) throw new Error("Missing table surface");
  const { width, depth, surfaceHeight, topThickness, wood } = parameters;
  const density = wood === "oak" ? 680 : 640;
  // The physical recipe uses exact rounded stock mass. A cheaper mesh or
  // material instance cannot change the dynamics and fracture masses.
  const pieces = stock.map((part) => ({
    id: part.id,
    parts: [part.id],
    mass: density * beveledBoxVolume(part.size, part.bevel),
    supports: part.ground ? [ground(part)] : [],
  }));
  const mass = pieces.reduce((sum, piece) => sum + piece.mass, 0);
  const centre: [number, number, number] = [0, 0, 0];
  for (const [index, piece] of pieces.entries()) {
    const part = stock[index];
    if (part === undefined) throw new Error("Table piece lost its stock position");
    for (const axis of [0, 1, 2] as const) centre[axis] += (part.center[axis] * piece.mass) / mass;
  }
  const foot = stock.filter((part) => part.ground);
  const supports: SupportPort[] = foot.map((part) => ({
    id: ground(part),
    part: part.id,
    contract: interiorSymbol("groundContact"),
    version: 1,
    pose: { position: [0, -part.size[1] / 2, 0], rotation: upright },
    required: true,
    tolerance: 0.001,
    // Symmetric nominal dead-load demand. Runtime contact distribution
    // and additional top loads require their own independent checks.
    mode: "requiresSupport",
    loadNewtons: (mass * 9.80665) / foot.length,
  }));
  const placement: AttachmentPort = {
    id: tableId("place"),
    part: top.id,
    contract: interiorSymbol("tabletopPlacement"),
    version: 1,
    pose: { position: [0, topThickness / 2, 0], rotation: upright },
    required: true,
    tolerance: 0.002,
    // The port is referenced from the actual flat finished plane. The
    // margin excludes the rounded edge and leaves a usable planar patch.
    clearance: {
      min: [-width / 2 + top.bevel, 0, -depth / 2 + top.bevel],
      max: [width / 2 - top.bevel, 0.25, depth / 2 - top.bevel],
    },
  };
  const topMass = pieces[0]?.mass;
  if (topMass === undefined) throw new Error("Tabletop has no fracture mass");
  supports.push({
    ...placement,
    id: tableId("topLoad"),
    contract: interiorSymbol("tabletopSupport"),
    mode: "supports",
    loadNewtons: centralLoad(stock, topMass),
  });
  const bonds = stock.flatMap((part) =>
    part.joins.map((other) => ({
      id: tableId(part.id + ".to." + other),
      pieces: [part.id, other] as const,
      cap: cut(part),
      resistance: 1,
    })),
  );
  const substance = interiorSymbol(wood),
    appearance = interiorSymbol(wood + "Oil"),
    endGrain = interiorSymbol("endGrain");
  return {
    schemaVersion: 1,
    accuracy: "exact",
    // Only the slab attains the outer X/Z envelope, and the ground stock
    // attains Y=0. The reference and coarse levels both preserve it.
    bounds: { min: [-width / 2, 0, -depth / 2], max: [width / 2, surfaceHeight, depth / 2] },
    parts: stock.map((part) =>
      part === top
        ? {
            id: part.id,
            type: part.type,
            pose: { position: part.center, rotation: upright },
          }
        : {
            id: part.id,
            type: part.type,
            parent: top.id,
            pose: {
              position: [part.center[0], part.center[1] - top.center[1], part.center[2]],
              rotation: upright,
            },
          },
    ),
    slots: stock.flatMap((part) => [
      { id: finish(part), part: part.id, substance, appearance, optical: { kind: "opaque" } },
      {
        id: cut(part),
        part: part.id,
        substance,
        appearance: endGrain,
        optical: { kind: "opaque" },
      },
    ]),
    attachments: [placement],
    supports,
    colliders: stock.map((part) => ({
      id: tableId(part.id + ".solid"),
      part: part.id,
      response: "solid",
      pose: identity,
      shape: { kind: "box", size: part.size },
    })),
    body: { kind: "dynamic", mass, centre },
    fracture: {
      kind: "local",
      pieces,
      bonds,
      recipe: await canonicalHash(["interior.table.fracture.v1", pieces, bonds, stock]),
    },
    lods: levels(
      stock,
      [...supports, placement].map((port) => port.id),
    ),
  };
}
