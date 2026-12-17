import { checkedGalleryValues, type GalleryBuilder, type GalleryMesh } from "@scenurgy/asset-sdk";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import civic from "@scenurgy/public-space-pack/gallery";
import exterior from "@scenurgy/streetscape-pack/gallery";
import type { Provider, ResolveRequest, Values } from "../../contracts";
import { assetResult, rejection } from "../../resolver/assets";

export const courtProviderId = "russia.sports-court";
export const gateWidth = 2.6;
export const courtFloor = 0.23;

type Colour = readonly [number, number, number];
type V = readonly [number, number, number];
const identity = [0, 0, 0, 1] as const;
const declaration = new Set(["width", "depth", "shade", "shadeSide", "rackCount", "finish", "rimHeight"]);
const paints = { slate: [0.19, 0.26, 0.29], rust: [0.39, 0.23, 0.17], sage: [0.22, 0.30, 0.24] } as const;
function numeric(source: Values, key: string, value: number, low: number, high: number, integer = false) {
  const field = source[key] ?? value;
  return typeof field === "number" && Number.isFinite(field) && field >= low && field <= high &&
    (!integer || Number.isInteger(field)) ? field : undefined;
}

/** The court's whole bearing envelope, not an arbitrary rectangle of paint.
 * Geometry and admission decode exactly the same constraints. 15×11 m
 * of play area remains independent of circulation and the dry waiting bay. */
export function courtSettings(v: Values = {}) {
  if (Object.keys(v).some(k => !declaration.has(k))) return;
  const width = numeric(v, "width", 21.4, 20.5, 27);
  const depth = numeric(v, "depth", 20, 19.6, 26);
  const rackCount = numeric(v, "rackCount", 3, 0, 4, true);
  const rimHeight = numeric(v, "rimHeight", 3.05, 2.6, 3.15);
  const shade = v.shade ?? true;
  const shadeSide = v.shadeSide ?? "left";
  const finish = v.finish ?? "rust";
  if (width === undefined || depth === undefined || rackCount === undefined || rimHeight === undefined ||
      typeof shade !== "boolean" || (shadeSide !== "left" && shadeSide !== "right") ||
      (finish !== "slate" && finish !== "rust" && finish !== "sage")) return;
  return { width, depth, rackCount, rimHeight, shade, shadeSide, finish } as const;
}

type Appearance = { material: string; stock?: NonNullable<GalleryMesh["stock"]>; color: Colour; roughness: number; metallic?: number };
type Shape = Pick<GalleryMesh, "positions" | "indices" | "normals">;
const stone: Appearance = { material: "sports-floor", stock: "paving", color: [.34, .352, .358], roughness: .89 };
const metal: Appearance = { material: "weathered-steel", stock: "metal", color: [.21, .26, .27], roughness: .69, metallic: .37 };
const roof: Appearance = { material: "sports-roof", stock: "metal", color: [.24, .28, .29], roughness: .74, metallic: .33 };
const stripe: Appearance = { material: "sports-stripe", color: [.81, .80, .73], roughness: .84 };

/** Batch by actual material, preserving individually inspectable logical
 * parts and contact roles. Wall, seats, roof and paint never become floors. */
export function geometry() {
  const batches = new Map<Appearance, { positions: number[]; normals: number[]; indices: number[];
    surfaces: NonNullable<GalleryMesh["surfaces"]>[number][] }>();
  const add = (a: Appearance, b: Shape, id: string) => {
    const tag = parseLocalId(id, "/sports-court");
    const g = batches.get(a) ?? { positions: [], normals: [], indices: [], surfaces: [] };
    if (!b.normals) throw Error("Court geometry requires physical normals");
    const first = g.indices.length, base = g.positions.length / 3;
    if (base + b.positions.length / 3 >= 65536) throw Error("Court mesh exceeds one addressable draw");
    for (const value of b.positions) g.positions.push(value);
    for (const value of b.normals) g.normals.push(value);
    for (const index of b.indices) g.indices.push(index + base);
    g.surfaces.push({ part: tag, slot: tag, firstIndex: first, indexCount: b.indices.length });
    batches.set(a, g);
  };
  const block = (id: string, a: Appearance, size: V, position: V, yTilt = 0) => {
    const part = parseLocalId(id, "/sports-court");
    add(a, makeBeveledBox({ id: part, slot: part, size, radius: 0, steps: 1, materialScale: 1,
      pose: { position, rotation: yTilt ? [Math.sin(yTilt / 2), 0, 0, Math.cos(yTilt / 2)] : identity },
    }), id);
  };
  const line = (id: string, ax: number, az: number, bx: number, bz: number, y: number, width = .05) => {
    const length = Math.hypot(bx - ax, bz - az);
    if (!length) return;
    const sx = (bz - az) * width / (2 * length), sz = (ax - bx) * width / (2 * length);
    add(stripe, {
      positions: new Float32Array([ax+sx,y,az+sz, ax-sx,y,az-sz, bx-sx,y,bz-sz, bx+sx,y,bz+sz]),
      normals: new Float32Array([0,1,0, 0,1,0, 0,1,0, 0,1,0]),
      indices: new Uint16Array([0,1,2,0,2,3]) }, id);
  };
  const finish = (): GalleryMesh[] => [...batches].map(([a,b], i) => ({
    ...a, part: parseLocalId("court-draw-" + i, "/sports-court"),
    positions: new Float32Array(b.positions), normals: new Float32Array(b.normals), indices: new Uint16Array(b.indices),
    surfaces: b.surfaces,
  }));
  return { block, line, finish };
}

export function card(cards: readonly GalleryBuilder[], id: string) {
  const found = cards.find(row => row.id === id);
  if (!found) throw Error("Missing native outdoor stock: " + id);
  return found;
}
/** Mount the original fixtures without losing their native operator surfaces. */
export async function fixture(builder: GalleryBuilder, id: string, r: ResolveRequest, override: Values,
  at: V, reverse = false): Promise<GalleryMesh[]> {
  const values = checkedGalleryValues(builder, { ...builder.presets[0]?.values,
    lod: (["near","mid","far"] as const)[r.lod], ...override });
  const result = await builder.build(values);
  const sign = reverse ? -1 : 1;
  return result.meshes.map(mesh => {
    const tag = (s: string) => parseLocalId(id + "." + s, "/sports-court");
    const positions = new Float32Array(mesh.positions);
    const normals = mesh.normals && new Float32Array(mesh.normals);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = sign * Number(positions[i]) + at[0];
      positions[i+1] = Number(positions[i+1]) + at[1];
      positions[i+2] = sign * Number(positions[i+2]) + at[2];
      if (normals) { normals[i] = sign * Number(normals[i]); normals[i+2] = sign * Number(normals[i+2]); }
    }
    return { ...mesh, positions, ...(normals && { normals }), part: tag(mesh.part),
      ...(mesh.surfaces && { surfaces: mesh.surfaces.map(s => ({...s, part:tag(s.part),slot:tag(s.slot)})) }) };
  });
}

export const sportsCourtProvider: Provider = {
  id: courtProviderId, classes: ["sports-court"], pinnedOnly: true,
  async build(r) {
    const p = courtSettings(r.params);
    if (!p) return rejection(r, "invalid", "Sports court dimensions or authored controls are outside their marked ranges.");
    const w = p.width / 2, d = p.depth / 2, y = courtFloor;
    const g = geometry();
    // Generate a single continuous collision floor. The front split assigns
    // only the central 2.6 m to the surveyed street seam; strips share vertices.
    const landing = 1.1;
    for (const sign of [-1, 1]) {
      const band = (p.width - gateWidth) / 2;
      g.block("front.runoff." + (sign < 0 ? "left":"right"), stone, [band,y,landing],
        [sign*(gateWidth/2+band/2),y/2,d-landing/2]);
    }
    g.block("access.walk.sports", stone, [gateWidth,y,landing], [0,y/2,d-landing/2]);
    g.block("floor.runoff", stone, [p.width,y,p.depth-landing], [0,y/2,-landing/2]);
    // Inset non-colliding sport finish and separate optical lines. They
    // never add a walking step or bake roof shadows into the surface.
    const sport: Appearance = { material: "sports-wearing-course", stock: "paving", color: paints[p.finish], roughness: .94 };
    const low = -d + 2.2, hi = low+11, lineY = y+.006;
    g.block("court.wearing-course", sport, [15.2,.003,11.2], [0,y+.003,(low+hi)/2]);
    for (const side of [-1,1]) {
      g.line("baseline."+String(side+1),-7.5,side<0?low:hi,7.5,side<0?low:hi,lineY);
      g.line("sideline."+String(side+1),side*7.5,low,side*7.5,hi,lineY);
      g.line("lane."+String(side+1),side*2.45,low,side*2.45,low+5.8,lineY);
    }
    g.line("line.free-throw",-2.45,low+5.8,2.45,low+5.8,lineY);
    const reach=1.21, ringGap=.15, rimRadius=.225, tube=.022, mountZ=low-.35;
    const hoopZ = mountZ + reach+ringGap+rimRadius+tube;
    const circle = 6.75, start = Math.asin(-(hoopZ-low)/circle);
    const segments = r.lod === 0 ? 24 : r.lod === 1 ? 14 : 8;
    for (let i=0;i<segments;i++) {
      const theta = (j:number) => start + (Math.PI-2*start)*j/segments;
      const a=theta(i), b=theta(i+1);
      g.line("arc."+i,circle*Math.cos(a),hoopZ+circle*Math.sin(a),
        circle*Math.cos(b),hoopZ+circle*Math.sin(b),lineY);
    }
    const rear = -d+.35, playFacing = p.shadeSide === "left" ? -1 : 1, waitingZ = d-2.65;
    // A low front rail leaves public sightlines. Tall rear rails intercept
    // a ball before the road; all steel meets the actual floor surface.
    for (const side of [-1, 1]) {
      const length=p.depth-1.10, edge=side*(w-.19), z=rear+length/2;
      for(let i=0;i<5;i++)g.block("rail-post."+String(side+1)+"."+i,metal,
        [.10,1.20,.10],[edge,y+.60,rear+i*length/4]);
      for(const level of [.33,1.04])g.block("rail-side."+String(side+1)+"."+String(level),metal,
        [.049,.058,length],[edge,y+level,z]);
      const front=d-.50, reach=w-gateWidth/2-.40;
      g.block("rail-gate-post."+String(side+1),metal,[.12,1.05,.12],[side*(gateWidth/2+.17),y+.525,front]);
      for(const level of [.38,.91])g.block("rail-front."+String(side+1)+"."+String(level),metal,
        [reach,.059,.054],[side*(w-.22-reach/2),y+level,front]);
    }
    for (let i=0;i<7;i++){
      const x=(i-3)*(p.width-.45)/6;
      g.block("backstop.post."+i,metal,[.09,2.25,.09],[x,y+1.125,rear]);
      if(i<6)for(let level=0;level<(r.lod===2?2:11);level++){
        const z=rear, max=r.lod===2?2:11;
        g.block("backstop.rail."+i+"."+level,metal,[(p.width-.45)/6,.038,.032],
          [x+(p.width-.45)/12,y+.21+level*1.90/(max-1),z]);
      }
    }
    if(p.shade) {
      // A solid pitched canopy only shelters the waiting end. Its posts
      // stand outside both the gate strip and every playable zone.
      const cx=playFacing*(w-3.05);
      const tilt=.071, dz=2.65, h=2.72, foot=.11;
      for (const sx of [-1,1]) for(const sz of [-1,1]) {
        const hh=h+Math.tan(tilt)*sz*dz/2;
        g.block("shade.post."+String(sx+1)+"."+String(sz+1),metal,[foot,hh,foot],
          [cx+sx*1.64,y+hh/2,waitingZ+sz*dz/2]);
      }
      g.block("shade.roof",roof,[3.58,.085,2.96],[cx,y+h,waitingZ],-tilt);
      if(r.lod<2)for(let i=0;i<5;i++)g.block("shade.seam."+i,metal,[.024,.033,2.96],
        [cx+(i-2)*.64,y+h+.055,waitingZ],-tilt);
    }
    for (let i=0;i<p.rackCount;i++) {
      const x=-playFacing*(4.7+i*.72);
      for (const ab of [-1,1]) g.block("rack.post."+i+"."+String(ab+1),metal,[.049,.78,.049],
        [x+ab*.20,y+.39,waitingZ]);
      g.block("rack.loop."+i,metal,[.45,.049,.049],[x,y+.759,waitingZ]);
    }
    const opts: Values = { height:p.rimHeight, glazing:"metal", reach, gap:ringGap, radius:rimRadius, tube, rake:0, padding:1.1, cords:10,
      trim:0x833f28, metal:0x3c5058, wear:.21 };
    const other = await Promise.all([
      fixture(card(civic, "basketball-hoop"), "basket", r, opts, [0,y,mountZ]),
      fixture(card(exterior, "waiting-seats"), "seat", r, { shell:"wood", places:3, gap:0,
        armEnds:true, width:.53, armStep:0 }, [playFacing*(w-3.05),y,waitingZ+.29], true),
    ]);
    return assetResult(r, courtProviderId, p, [...g.finish(),...other.flat()], 0, {x:0,y:0,z:0});
  },
};
