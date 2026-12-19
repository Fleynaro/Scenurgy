import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { metres } from "../../../spacecraft/ships/cruiser/mesh";
import {
  mountedAft,
  venatorSockets,
  type SideHangarSide,
} from "../../../spacecraft/ships/venator/mounts";
import type { VenatorRefitParameters } from "../../../spacecraft/ships/venator/refit";

const leaves = [
  ["ForeUpper", 1, 1],
  ["AftLower", -1, -1],
  ["AftUpper", -1, 1],
  ["ForeLower", 1, -1],
] as const;
type LeafName = (typeof leaves)[number][0];

/** @param side - Physical flank. @param leaf - Local semantic leaf name.
 * @returns A stable, independently poseable owner in ship space. Keep the
 * historical starboard IDs to preserve existing controls and damage picks. */
const leafId = (side: SideHangarSide, leaf: LeafName) =>
  (side < 0 ? "portSideGate" : "sideGate") + leaf;

/** @param side - Physical occurrence. @returns All four owned leaf IDs. */
export const sideDoorParts = (side: SideHangarSide) => leaves.map(([leaf]) => leafId(side, leaf));

type Pt = readonly [number, number];
// Closed contour edges, in the same order as the four projected leaf corners.
const rimEdges = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
] as const;
const { clearWidth, clearHeight, depth } = venatorSockets.aft;
const [cx, floor, cz] = mountedAft;
const half = clearWidth * 0.5 + 0.18,
  height = clearHeight * 0.5 + 0.1;
const travel = half + height + 0.8;

/** Four rigid, staggered diagonal leaves travel along the ship into the fore
 * and aft cheeks of the notch. Their overlapping projected plates describe
 * a diamond as they part. None scales, folds into the visible room, or uses
 * an opaque picture of a shutter; the membrane remains a separate optical draw.
 * @param p - Fitted carrier dimensions, from the same recipe as the hangar frame.
 * @param lod - Leaves remain on all levels; only the fine pressed seams disappear at Far.
 * @param side - Selects the transverse flank; fore/aft travel follows the same ship stations.
 * @returns Four solid semantic leaves authored fully open plus their independent slide drive. */
export function sideBayDoors(p: VenatorRefitParameters, lod: 0 | 1 | 2, side: SideHangarSide) {
  const meshes = leaves.map(([leaf, u, v], track): GalleryMesh => {
    const positions: number[] = [],
      normals: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    // The full-open mesh is tucked behind the jamb. Successive plates lie in
    // distinct radial tracks, with free play even at the bevel's thickest point.
    const shellX = cx + depth / 2 - 1.65 + 0.31 * track;
    const pos = ([z, y]: Pt, radial: number): Vec3 =>
      metres(p, [side * (shellX + radial), floor + clearHeight / 2 + y, cz + z + u * travel]);
    // The real projected chamfers are close to 45 degrees, not stretched to
    // the 48:18 opening. Extra plate width disappears into each side pocket.
    const A: Pt = [u * half, v * height],
      B: Pt = [-u * height, v * height];
    const C: Pt = [u * height, -v * height],
      D: Pt = [u * half, -v * height];
    const outline = [A, B, C, D] as const;
    const mix = (a: Pt, b: Pt, t: number): Pt => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ];
    const inside: Pt = [(u * half) / 2, 0];
    const inset = [
      mix(A, inside, 0.035),
      mix(B, inside, 0.035),
      mix(C, inside, 0.035),
      mix(D, inside, 0.035),
    ] as const;
    const drawn = (a: Vec3, b: Vec3, c: Vec3, tone: readonly [number, number, number]) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const,
        ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
      const n = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0],
      ] as const;
      const k = Math.hypot(...n),
        k0 = positions.length / 3;
      for (const point of [a, b, c]) {
        positions.push(...point);
        normals.push(n[0] / k, n[1] / k, n[2] / k);
        colors.push(tone[0], tone[1], tone[2], 1);
      }
      indices.push(k0, k0 + 1, k0 + 2);
    };
    const faceTone = [0.105 + track * 0.009, 0.12 + track * 0.008, 0.151 + track * 0.008] as const;
    const edgeTone = [0.38, 0.365, 0.325] as const;
    for (const dir of [-1, 1]) {
      // Outward winding is chosen from the true face normal; normalizing after
      // scaling preserves the bevel light when length and beam differ.
      const surface = (
        a: Pt,
        b: Pt,
        c: Pt,
        ra: number,
        rb: number,
        rc: number,
        tone: readonly [number, number, number],
      ) => {
        const pa = pos(a, ra),
          pb = pos(b, rb),
          pc = pos(c, rc);
        const nx = (pb[1] - pa[1]) * (pc[2] - pa[2]) - (pb[2] - pa[2]) * (pc[1] - pa[1]);
        if (side * dir * nx < 0) drawn(pa, pc, pb, tone);
        else drawn(pa, pb, pc, tone);
      };
      const lip = dir * 0.115,
        back = dir * 0.069;
      const [ia, ib, ic, id] = inset;
      surface(ia, ib, ic, lip, lip, lip, faceTone);
      surface(ia, ic, id, lip, lip, lip, faceTone);
      for (const [i, next] of rimEdges) {
        const a = outline[i],
          b = outline[next],
          ai = inset[i],
          bi = inset[next];
        const color = i === 1 ? edgeTone : ([0.19, 0.208, 0.218] as const);
        surface(a, b, bi, back, back, lip, color);
        surface(a, bi, ai, back, lip, lip, color);
      }
      // A restrained pressed seam follows the diagonal rather than adding
      // bright controls or hazard stripes absent from the source image.
      if (lod < 2) {
        const pt = (t: number, s: number) => mix(mix(B, C, t), A, s);
        const a = pt(0.13, 0.12),
          b = pt(0.81, 0.12),
          c = pt(0.81, 0.133),
          d = pt(0.13, 0.133);
        const r = lip + dir * 0.009,
          seam = [0.062, 0.071, 0.085] as const;
        surface(a, b, c, r, r, r, seam);
        surface(a, c, d, r, r, r, seam);
      }
    }
    // Close the plate edges as actual plate stock. This matters when looking
    // across the door from the bay, not just straight at the exterior face.
    for (const [i, next] of rimEdges) {
      const a = outline[i],
        b = outline[next],
        p0 = pos(a, -0.069),
        p1 = pos(b, -0.069),
        p2 = pos(b, 0.069),
        p3 = pos(a, 0.069);
      const edge = [0.19, 0.196, 0.2] as const;
      // A port track reverses radial winding, but opens into the same fore/aft pockets.
      if (side * u * v > 0) {
        drawn(p0, p2, p1, edge);
        drawn(p0, p3, p2, edge);
      } else {
        drawn(p0, p1, p2, edge);
        drawn(p0, p2, p3, edge);
      }
    }
    const part = leafId(side, leaf);
    return {
      part,
      material: "star-wars:venator-side-door-armour",
      color: [1, 1, 1],
      roughness: 0.48,
      metallic: 0.52,
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      colors: new Float32Array(colors),
      indices: new Uint16Array(indices),
      surfaces: [
        {
          part,
          slot: parseLocalId(part + ".armour", "/venator/installation/side-doors"),
          firstIndex: 0,
          indexCount: indices.length,
        },
      ],
    };
  });
  const control: MechanismControl = {
    id: side < 0 ? "portHangarDoors" : "starboardHangarDoors",
    label: side < 0 ? "Port hangar doors" : "Starboard hangar doors",
    endpointLabels: ["Closed", "Open"],
    initial: 1,
    durationTicks: 144,
    outputs: leaves.map(([leaf, direction]) => ({
      kind: "translate",
      part: leafId(side, leaf),
      delta: metres(p, [0, 0, travel * direction]),
    })),
  };
  return { meshes, control };
}
