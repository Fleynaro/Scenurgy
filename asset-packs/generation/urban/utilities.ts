import { turnBayWidthAt } from "@scenurgy/routes-pack/roadway";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import {
  poleArm,
  studSocket,
} from "@scenurgy/utilities-pack/service-pole/sockets";
import type { Context, Instance, PageInput, XZ, XYZ } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, pointBounds, touches } from "../core/spatial";
import { address, heading, offset } from "./metric";
import { allocate } from "./projection";
import type { StreetGrade } from "./street-lift";
import type { RoadPiece } from "./types";

const availability = (c: Context) =>
  c.era === "medieval" || c.era === "scifi"
    ? 0
    : (c.overheadUtilities ??
      (c.region === "russia" ? 0.62 : c.region === "american" ? 0.3 : 0));

/** @param piece - Physical trimmed road, not the original centreline.
 * @returns A continuous local run along a single outside kerb. Slips, bridges,
 * steep or curved sections and tramways keep their own infrastructure. */
export function planUtilities(
  piece: RoadPiece,
  seed: number,
  contextAt: (p: XZ) => Context,
  grade?: StreetGrade,
) {
  const { at, route, yaw, id } = piece;
  if (
    piece.classId !== "road" ||
    route.links.length !== 1 ||
    route.tram?.length
  )
    return;
  const link = route.links[0];
  if (
    !link ||
    link.bend ||
    link.deck ||
    link.use ||
    link.transitOnly ||
    link.crossing
  )
    return;
  const a = route.nodes[link.from],
    b = route.nodes[link.to];
  if (!a || !b) return;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  if (length < 25 || length > 250 || Math.abs(a.y - b.y) > 0.03) return;
  const choice = dice(seed, address(id, "utility-admission"));
  const c = contextAt(at);
  if (
    choice >= availability(c) ||
    ((c.centrality ?? 0) > 0.82 && c.overheadUtilities === undefined)
  )
    return;
  const dir = heading(a, b);
  const sign = dice(seed, address(id, "utility-bank")) < 0.5 ? -1 : 1;
  const geometry = allocate(link, c);
  const walk = sign < 0 ? geometry.walkLeft : geometry.walkRight;
  if ((walk ?? 0) < 1.55) return;
  // A small clear band by the outer kerb is reserved for the upright; the
  // remaining pedestrian width and the entire carriageway are unobstructed.
  const endMargin = 5;
  const n = Math.ceil((length - 2 * endMargin) / 31);
  const local = (metres:number) => {
    const bay=route.turnBay, d=bay?.end==="end"?length-metres:metres;
    const width=bay?turnBayWidthAt(link.width,bay,d):link.width;
    return offset(a,dir,sign*(width/2-.58),metres);
  };
  const world = (q: XZ) => offset(at, yaw, q.x, q.z);
  const posts = Array.from({ length: n + 1 }, (_, i) => {
    const q = local(endMargin + ((length - 2 * endMargin) * i) / n);
    return { ...q, y: a.y + 0.15 + (grade?.at(world(q)) ?? 0) };
  });
  // Never bridge a suppressed district, even if both end poles admit the
  // recipe. Probe the whole short span at regular stations, not at LOD vertices.
  for (
    let k = 0, probes = Math.ceil((length - 2 * endMargin) / 4);
    k <= probes;
    k++
  ) {
    const q = world(local(endMargin + ((length - 2 * endMargin) * k) / probes));
    if (choice >= availability(contextAt(q))) return;
  }
  const concrete = c.region === "russia";
  const poles = {
    height: concrete ? 8.15 : 8.45,
    radius: concrete ? 0.13 : 0.14,
    taper: 0.63,
    span: 1.65,
    stagger: 0,
    spacing: 0.095,
    paired: 2,
    reach: 0.86,
    levels: 1,
    fins: concrete ? 3 : 2,
    stock: concrete ? "stone" : "wood",
    squared: concrete,
    collars: concrete ? 1 : 0,
    boot: concrete ? 0.085 : 0,
    wood: 0x635142,
    stone: 0x9b9b91,
    ceramic: concrete ? 0x504038 : 0x668980,
  } as const;
  return { posts, poles, yaw: dir };
}

type UtilityPlan = NonNullable<ReturnType<typeof planUtilities>>;
const strandSlot = parseLocalId("overhead-strand", "/street");

/** @returns One smooth, static, low-index batch. The sag goes to zero exactly
 * on each cap; socket-to-socket distances, not random vertex motion, set the
 * amount of sag. This is scenery, not a simulated electric network. */
export function wireGeometry(plan: UtilityPlan, lod: 0 | 1 | 2): GalleryMesh {
  const xyz: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const surfaces: NonNullable<GalleryMesh["surfaces"]>[number][] = [];
  const arm = poleArm(plan.poles, 0);
  const segments = lod === 0 ? 12 : lod === 1 ? 8 : 5,
    sides = lod === 0 ? 6 : 4;
  const radius = 0.012;
  for (let span = 0; span + 1 < plan.posts.length; span++) {
    const a = plan.posts[span],
      b = plan.posts[span + 1];
    if (!a || !b) continue;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const sag = Math.min(1.2, d * 0.035);
    const dx = (b.x - a.x) / d,
      dz = (b.z - a.z) / d;
    for (const side of [-1, 1]) {
      for (let j = 0; j < plan.poles.paired; j++) {
        const h = studSocket(arm, side, j);
        const k = offset({ x: 0, z: 0 }, plan.yaw, h.x, h.z);
        const vertex = xyz.length / 3,
          first = indices.length;
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          const y = a.y + (b.y - a.y) * t + h.y - 4 * sag * t * (1 - t);
          const x = a.x + (b.x - a.x) * t + k.x,
            z = a.z + (b.z - a.z) * t + k.z;
          const incline = (b.y - a.y - 4 * sag * (1 - 2 * t)) / d;
          const up = 1 / Math.hypot(1, incline);
          for (let s = 0; s < sides; s++) {
            const angle = (2 * Math.PI * s) / sides,
              ca = Math.cos(angle),
              sa = Math.sin(angle) * up;
            const nx = dz * ca - dx * incline * sa,
              nz = -dx * ca - dz * incline * sa;
            xyz.push(x + radius * nx, y + radius * sa, z + radius * nz);
            normals.push(nx, sa, nz);
          }
        }
        for (let i = 0; i < segments; i++) {
          for (let s = 0; s < sides; s++) {
            const u = vertex + i * sides + s,
              v = vertex + i * sides + ((s + 1) % sides);
            indices.push(u, v, u + sides, v, v + sides, u + sides);
          }
        }
        surfaces.push({
          part: "wire." + span + "." + side + "." + j,
          slot: strandSlot,
          firstIndex: first,
          indexCount: indices.length - first,
        });
      }
    }
  }
  return {
    part: "overhead-strands",
    material: "insulated-utility-strand",
    stock: "metal",
    roughness: 0.66,
    metallic: 0.32,
    color: [0.073, 0.068, 0.058],
    positions: Float32Array.from(xyz),
    normals: Float32Array.from(normals),
    indices: Uint16Array.from(indices),
    surfaces,
  };
}

/** One cold native recipe is reused at every surveyed pole transform. If the
 * native supplier is unavailable or a site is claimed, publish neither
 * the posts nor their cables. The trim owner owns all the connected stock. */
export async function realizeUtilities(
  input: PageInput,
  piece: RoadPiece,
  plan: UtilityPlan,
): Promise<Instance[]> {
  const { posts, poles, yaw } = plan;
  const context = input.contextAt(piece.at);
  const toWorld = (p: XYZ) => ({
    ...offset(piece.at, piece.yaw, p.x, p.z),
    y: piece.at.y + p.y,
  });
  const installed = posts.map(toWorld);
  if (
    installed.some((p) =>
      input.reservations.some((r) =>
        touches(r.bounds, expand(pointBounds(p), 0.75)),
      ),
    )
  )
    return [];
  if (input.crop && !touches(input.crop, expand(boundsOf(installed), 0.8)))
    return [];
  const id = address(piece.id, "overhead");
  const r = await input.resolve({
    id,
    providerId: "utilities.service-pole",
    classId: "service-pole",
    seed: 0,
    context,
    lod: input.lod,
    params: poles,
    ...(input.signal && { signal: input.signal }),
  });
  if (r.issue) return [];
  const { meshes, providerId, params } = r.asset;
  return [
    ...installed.map((at, i) => ({
      id: address(id, "pole", i),
      source: piece.source,
      classId: "service-pole",
      providerId,
      meshes,
      params,
      at,
      yaw: piece.yaw + yaw,
      context,
    })),
    {
      id,
      source: piece.source,
      classId: "overhead-utility-line",
      providerId: "routes:overhead-utility-line",
      meshes: [wireGeometry(plan, input.lod)],
      params: { poles: posts.length, strands: 2 * poles.paired },
      at: piece.at,
      yaw: piece.yaw,
      context,
    },
  ];
}
