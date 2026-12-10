import { canonicalHash } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type {
  AssetConstruction,
  AssetLod,
  AssetPart,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { measureBeveledBoxCost } from "@scenurgy/base-pack";
import type { BeveledBoxInput } from "@scenurgy/base-pack";
import { chairId, interior } from "./stock";
import type { ChairMember } from "./stock";
import type { ChairParameters } from "./parameters";

/** Finest cross-sectional edge refinement used by this version of the chair. */
const nearSteps = 3;
const upright = [0, 0, 0, 1] as const;

/** @param member - Stock identity. @returns Its stable visible appearance slot. */
function visible(member: ChairMember): LocalId {
  return chairId(member.id + ".finish");
}
/** @param member - Stock identity. @returns The prepared cut surface slot. */
const cap = (member: ChairMember) => chairId(member.id + ".cap");

/**
 * @param member - Original prepared stock.
 * @param level - Selected valid level, zero for the refined representation.
 * @returns Exact bounded geometry inputs with unchanged material binding.
 */
export function chairBatch(member: ChairMember, level: number): BeveledBoxInput {
  return {
    id: chairId(member.id + ".mesh"),
    slot: visible(member),
    size: member.size,
    radius: level === 0 ? member.bevel : 0,
    steps: level === 0 ? nearSteps : 1,
    pose: member.pose,
    materialScale: member.padded ? 0.38 : 0.65,
  };
}

/**
 * Asset-local envelope of the sharp stock across all representation levels.
 * The only tilted stock rotates about X. Its YZ rectangle projects as the
 * sum of each half-side's absolute contribution to the target axis.
 * @param stock - All solids in the chair frame.
 * @param lean - Tilt magnitude in radians used by the back assembly.
 * @returns Conservative XYZ bounds in metres enclosing collision and every LOD.
 */
function bounds(stock: readonly ChairMember[], lean: number): AssetConstruction["bounds"] {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const member of stock) {
    const tilted = member.pose.rotation[0] !== 0;
    const [x, y, z] = member.size;
    const sin = tilted ? Math.sin(lean) : 0,
      cos = tilted ? Math.cos(lean) : 1;
    const half: Vec3 = [x / 2, (y * cos + z * sin) / 2, (y * sin + z * cos) / 2];
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], member.pose.position[axis] - half[axis]);
      max[axis] = Math.max(max[axis], member.pose.position[axis] + half[axis]);
    }
  }
  return { min, max };
}

/**
 * Compute analytic volume of a stock box expanded by its rounded radius.
 * Faces contribute slabs, edge wedges combine into three cylinders and
 * eight corner octants combine into a sphere. This keeps each piece mass
 * stable when the visual mesh changes tessellation.
 * @param member - Stock in its centred frame.
 * @param woodDensity - Assigned wood kilograms per cubic metre.
 * @returns Positive mass in kilograms.
 */
function pieceMass(member: ChairMember, woodDensity: number): number {
  const r = member.bevel;
  const [width, height, depth] = member.size;
  const a = width - 2 * r,
    b = height - 2 * r,
    c = depth - 2 * r;
  const volume =
    a * b * c +
    2 * r * (a * b + b * c + c * a) +
    Math.PI * r * r * (a + b + c) +
    (4 * Math.PI * r ** 3) / 3;
  return volume * (member.padded ? 210 : woodDensity);
}

/**
 * Build the pin-stable renderer-neutral description from geometry-driving
 * stock. Material, support, collision and fracture keys all derive from the
 * same piece identity. Runtime systems own installation and damage effects.
 * @param stock - Deterministic chair construction.
 * @param parameters - Canonical family and physical parameters used by the stock.
 * @returns Prepared immutable-data relationships and resource estimates.
 */
export async function chairDescriptor(
  stock: readonly ChairMember[],
  parameters: ChairParameters,
): Promise<AssetConstruction> {
  const seat = stock.find((member) => member.id === chairId("seat"));
  const contact =
    parameters.style === "upholstered"
      ? stock.find((member) => member.id === chairId("seatPad"))
      : seat;
  if (seat === undefined || contact === undefined)
    throw new Error("Chair construction is missing its sitting surface");
  const origin = seat.pose.position;
  const density = parameters.wood === "oak" ? 680 : 640;
  const masses = stock.map((member) => pieceMass(member, density));
  const mass = masses.reduce((total, value) => total + value, 0);
  const centre: [number, number, number] = [0, 0, 0];
  for (const [index, member] of stock.entries()) {
    const value = masses[index];
    if (value === undefined) throw new Error("Chair member did not receive a mass");
    for (const axis of [0, 1, 2] as const)
      centre[axis] += (member.pose.position[axis] * value) / mass;
  }
  const foot = stock.filter((member) => member.foot);
  const supports = foot.map((member) => ({
    id: chairId(member.id + ".ground"),
    part: member.id,
    contract: interior("groundContact"),
    version: 1,
    pose: { position: [0, -member.size[1] / 2, 0] as const, rotation: upright },
    required: true,
    tolerance: 0.001,
    // This is a demanded gravity reaction, not a certification of a floor
    // or a structural load claim beyond the nominal prepared mass.
    mode: "requiresSupport" as const,
    loadNewtons: (mass * 9.80665) / foot.length,
  }));
  const attachments = [
    {
      id: chairId("sit"),
      part: contact.id,
      contract: interior("seatedPose"),
      version: 1,
      pose: { position: [0, contact.size[1] / 2, 0.014] as const, rotation: upright },
      required: true,
      tolerance: 0.004,
    },
  ];
  const parts: readonly AssetPart[] = stock.map((member) => {
    if (member === seat) return { id: member.id, type: member.type, pose: member.pose };
    const [x, y, z] = member.pose.position;
    return {
      id: member.id,
      type: member.type,
      parent: seat.id,
      pose: {
        position: [x - origin[0], y - origin[1], z - origin[2]],
        rotation: member.pose.rotation,
      },
    };
  });
  const slots: readonly SurfaceSlot[] = stock.flatMap((member) => {
    const substance = interior(member.padded ? "leather" : parameters.wood);
    const appearance = interior(member.padded ? "saddleLeather" : parameters.wood + "Oil");
    return [
      { id: visible(member), part: member.id, substance, appearance, optical: { kind: "opaque" } },
      {
        id: cap(member),
        part: member.id,
        substance,
        appearance: interior(member.padded ? "cutPadding" : "endGrain"),
        optical: { kind: "opaque" },
      },
    ];
  });
  const pieces = stock.map((member, index) => {
    const value = masses[index];
    if (value === undefined) throw new Error("Chair fracture mass missing");
    return {
      id: member.id,
      parts: [member.id],
      mass: value,
      supports: member.foot ? [chairId(member.id + ".ground")] : [],
    };
  });
  const bonds = stock.flatMap((member) =>
    member.joins.map((join) => ({
      id: chairId(member.id + ".to." + join),
      pieces: [member.id, join] as const,
      resistance: member.padded ? 0.45 : 1,
      cap: cap(member),
    })),
  );
  const ports = [...supports, ...attachments].map((port) => port.id);
  const lods: AssetLod[] = [0, 1].map((level) => {
    let maxTriangles = 0,
      maxBytes = 0;
    for (const member of stock) {
      const cost = measureBeveledBoxCost(chairBatch(member, level));
      maxTriangles += cost.triangles;
      maxBytes += cost.bytes;
    }
    // A sharp corner lies at √3 r from the core corner, versus r for
    // the rounded level. Maximum r is a conservative rounded-to-sharp bound.
    const deviation = level === 0 ? 0 : Math.max(...stock.map((member) => member.bevel));
    return {
      level,
      deviation,
      maxTriangles,
      maxBytes,
      exactParts: stock.map((member) => member.id),
      ports,
    };
  });
  const colliders = stock.map((member) => ({
    id: chairId(member.id + ".solid"),
    part: member.id,
    response: "solid" as const,
    pose: { position: [0, 0, 0] as const, rotation: upright } satisfies LocalPose,
    shape: { kind: "box" as const, size: member.size },
  }));
  return {
    schemaVersion: 1,
    bounds: bounds(stock, parameters.lean),
    accuracy: "conservative",
    parts,
    slots,
    attachments,
    supports,
    body: { kind: "dynamic", mass, centre },
    colliders,
    fracture: {
      kind: "local",
      pieces,
      bonds,
      recipe: await canonicalHash([
        "interior.chair.fracture.v1",
        pieces,
        bonds,
        stock.map((member) => ({ id: member.id, size: member.size, bevel: member.bevel })),
      ]),
    },
    lods,
  };
}
