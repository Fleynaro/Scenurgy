import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Asset, ResolveRequest, XZ } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { offset } from "./metric";

export const parkingLayout = "residential-parking-pocket";
export const parkingRise = 0.23;
export const parkingThroat = 3.54;
export const parkingRamp = 2.30;
export const bayLength = 5.04;
export const bayWidth = 2.62;
export const feederWidth = 2.82;
export const throatBackset = -0.57;

/** The pocket runs normal to a longitudinal path. x is measured beyond the
 * outside of that path, not from a street or a geographical coordinate. */
export function parkingBands(feeder: number) {
  return [
    { run: 0, z: throatBackset, half: parkingThroat / 2, y: parkingRise },
    { run: parkingRamp, z: 0, half: feederWidth / 2, y: 0 },
    { run: parkingRamp + feeder, z: 0, half: feederWidth / 2, y: 0 },
    { run: parkingRamp + feeder, z: 0, half: bayWidth / 2, y: 0 },
    { run: parkingRamp + feeder + bayLength, z: 0, half: bayWidth / 2, y: 0 },
  ] as const;
}

export function parkingOutline(feeder: number): readonly XZ[][] {
  const b = parkingBands(feeder);
  return [[b[0], b[1]], [b[1], b[2]], [b[3], b[4]]].map(([a, z]) => [
    { x: a!.run, z: a!.z - a!.half }, { x: a!.run, z: a!.z + a!.half },
    { x: z!.run, z: z!.z + z!.half }, { x: z!.run, z: z!.z - z!.half },
  ]);
}

export function parkingTop(feeder: number, x: number, z: number) {
  if (x < -1e-5 || x > parkingRamp + feeder + bayLength + 1e-5) return;
  const mix = Math.max(0, 1 - x / parkingRamp);
  const centre = throatBackset * mix;
  const half = x <= parkingRamp + feeder
    ? (feederWidth + (parkingThroat - feederWidth) * mix) / 2 : bayWidth / 2;
  if (Math.abs(z - centre) <= half - 0.075) return parkingRise * mix;
  return undefined;
}

export function parkingSpan(feeder: number) {
  return parkingRamp + feeder + bayLength;
}

const minZ = throatBackset - parkingThroat / 2;
const maxZ = Math.max(throatBackset + parkingThroat / 2, feederWidth / 2);
export const parkingBounds = { midpoint: (minZ + maxZ) / 2, depth: maxZ - minZ } as const;

function decode(r: ResolveRequest) {
  const { layout, feeder, side } = r.params ?? {};
  if (layout !== parkingLayout || r.strictEra === "medieval" ||
      r.context?.region !== "russia" || (r.context.era && r.context.era !== "modern") ||
      typeof feeder !== "number" || !Number.isFinite(feeder) || feeder < 2 || feeder > 4.3 ||
      (side !== 1 && side !== -1) ||
      Object.keys(r.params ?? {}).some(k => !["layout", "feeder", "side"].includes(k))) return;
  return { layout, feeder, side };
}

/** Only the new branch is built. The raised resident walk is the original
 * continuous concrete course and touches the ramp without a second top. */
export function residentialParkingPaving(r: ResolveRequest) {
  const p = decode(r);
  if (!p) return rejection(r, "conflict", "Parking needs a signed dry residential pocket.");
  const bands = parkingBands(p.feeder);
  const meshes: GalleryMesh[] = [];
  const span = parkingSpan(p.feeder);
  const common = (name: string, stock: "asphalt" | "paving", shade: readonly [number, number, number],
    points: readonly (readonly [number, number, number])[], face: boolean) => {
    const part = parseLocalId(name, "/paving");
    const positions = new Float32Array(points.flatMap(([x, y, z]) =>
      [-p.side * (x - span / 2), y, z - parkingBounds.midpoint]));
    const indices = new Uint32Array(face === (p.side === 1) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    const color: [number, number, number] = [...shade];
    meshes.push({ part, material: name.startsWith("parking-edge") ? "service-bay" :
      name.endsWith("riser") ? "parking-concrete" : "service-lane",
    stock, color, positions, indices, metallic: 0, roughness: 0.91,
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: indices.length }] });
  };
  const wet = r.context?.wetness ?? 0;
  const snow = r.context?.snow ?? 0;
  const tone = 0.42 - 0.08 * wet + 0.12 * snow;
  const asphalt = [tone, tone - 0.015, tone - 0.033] as const;
  const edge = [tone * 0.93, tone * 0.90, tone * 0.85] as const;
  for (const [index, a, b] of [[0,bands[0],bands[1]],[1,bands[1],bands[2]],[2,bands[3],bands[4]]] as const) {
    // Keep the deck just clear of the untouched raw terrain once level.
    const ay = a.y || 0.008, by = b.y || 0.008;
    common(["parking-ramp", "parking-feeder", "parking-stall"][index]!, "asphalt", asphalt,
      [[a.run,ay,a.z-a.half],[a.run,ay,a.z+a.half],[b.run,by,b.z+b.half],[b.run,by,b.z-b.half]], false);
    if (index === 2) continue;
    // Vertical buried sides do not cast a second horizontal driving face.
    for (const hand of [-1,1]) common("parking-" + index + "-" + (hand > 0 ? "front" : "back") + "-riser", "paving", edge, [
      [a.run,-0.045,a.z+hand*a.half],[a.run,ay,a.z+hand*a.half],
      [b.run,by,b.z+hand*b.half],[b.run,-0.045,b.z+hand*b.half],
    ], hand > 0);
  }
  // One berth, empty by construction. The low-poly LOD still has a floor;
  // thin and weathered side markings need not alias from a kilometre away.
  if (r.lod !== 2) {
    const first = bands[3].run + 0.21, last = bands[4].run - 0.18;
    for (const hand of [-1,1]) {
      const z = hand * (bayWidth / 2 - 0.091);
      common("parking-edge-" + (hand > 0 ? "front" : "back"), "asphalt", [0.77,0.75,0.655],
        [[first,0.011,z-0.026],[first,0.011,z+0.026],[last,0.011,z+0.026],[last,0.011,z-0.026]], false);
    }
  }
  return assetResult(r, "base.public-paving", p, meshes, 0, { x: 0, y: 0, z: 0 });
}

export function parkingStockFits(stock: Asset, feeder: number) {
  return stock.providerId === "base.public-paving" && stock.params?.layout === parkingLayout &&
    Math.abs(stock.max.x - stock.min.x - parkingSpan(feeder)) < 1e-3 &&
    Math.abs(stock.max.z - stock.min.z - parkingBounds.depth) < 1e-3 &&
    Math.abs(stock.max.y - parkingRise) < 1e-3 &&
    ["parking-ramp", "parking-feeder", "parking-stall"].every(part =>
      stock.meshes.some(m => m.part === part && m.indices.length === 6));
}

/** Direction about the drive frame, +Z is forward. */
export function parkingTurn(yaw: number, x: number, z: number) {
  return offset({ x: 0, z: 0 }, yaw, x, z);
}
