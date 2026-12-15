import { applyPose, rotateVector } from "@scenurgy/asset-sdk";
import type { Draft, Shape, V } from "@scenurgy/buildings-pack/houses/draft";
import { rotation, type StockSection } from "@scenurgy/buildings-pack/houses/mesh";

/** Existing survey controls, not another quality or material slider.
 * Pitch describes the metal roll width, not the roof's slope. */
export interface RoofLots {
  readonly age: number;
  readonly wear: number;
  readonly repairs: number;
  readonly ribPitch?: number;
  readonly localizedRepairs?: boolean;
}

interface Patch {
  points: readonly V[];
  normal: V;
  lot: number;
}

/** Clip a convex sheet in site metres, retaining its vertex order.
 * A cut precisely through a hip corner must not add that corner twice. */
function clip(points: readonly V[], axis: 0 | 2, at: number, side: 1 | -1): V[] {
  const result: V[] = [];
  let a = points.at(-1);
  if (!a) return result;
  for (const b of points) {
    const da = (a[axis] - at) * side, db = (b[axis] - at) * side;
    if ((da < -1e-6 && db > 1e-6) || (da > 1e-6 && db < -1e-6)) {
      const t = da / (da - db);
      result.push([a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1]), a[2]+t*(b[2]-a[2])]);
    }
    if (db >= -1e-6) result.push(b);
    a = b;
  }
  return result;
}

/** Physical roof skins are either pitched boxes (lift slabs, walk-ups),
 * or the three/four-sided cheeks of a hip. Their upper planes can be
 * divided without a decorative overlay or changing the weather seal. */
function upper(s: Shape, patches: Patch[]) {
  if (s.points) {
    const [a, b, c] = s.points;
    if (!a || !b || !c) return;
    const x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2];
    const u = c[0]-a[0], v = c[1]-a[1], w = c[2]-a[2];
    const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u;
    if (Math.abs(ny) < 1e-6) return;
    const length = Math.hypot(nx,ny,nz)*Math.sign(ny);
    const normal: V = [nx/length,ny/length,nz/length];
    return { normal, points: ny > 0 ? s.points : [...s.points].reverse() };
  }
  const [x, y, z] = s.size;
  const pose = { position: s.center, rotation: rotation(s.options) };
  const at = (i: number, j: number, k: number) =>
    applyPose([i*x/2,j*y/2,k*z/2], pose);
  // Preserve the factory's base and four returns, winding outward.
  const a = at(-1,1,-1), b = at(-1,1,1), c = at(1,1,1), d = at(1,1,-1);
  const e = at(-1,-1,-1), f = at(-1,-1,1), g = at(1,-1,1), h = at(1,-1,-1);
  function face(points: V[], n: V) {
    patches.push({ points, normal: rotateVector(n, pose.rotation), lot: 1 });
  }
  face([e,h,g,f],[0,-1,0]);
  face([e,f,b,a],[-1,0,0]);
  face([g,h,d,c],[1,0,0]);
  face([h,e,a,d],[0,0,-1]);
  face([f,g,c,b],[0,0,1]);
  return { normal: rotateVector([0,1,0],pose.rotation), points: [a,b,c,d] };
}

/** @param d - Admitted native construction, no camera or illumination.
 * @param p - Existing maintenance/roll controls.
 * @param felt - Bitumen ages towards grey, patched courses are darker.
 * @returns A bounded optional section for each exposed roof. Material and
 * pick ranges are unchanged; adjacent sheets only use vertex pigment. The
 * same coat runs down the slope rather than across the eaves. Batch long
 * runs of neighbouring sheets together, especially in city projections. */
export function roofLots(d: Draft, p: RoofLots, felt: boolean) {
  // The patina of one paint order is shared across the whole property.
  // New, clean stock should look quite uniform. Never use orientation,
  // sun position or the current camera to modulate reflectance.
  const patina = (0.36 + 0.64*d.random("roof.exposure")) * (0.56*p.age + 0.44*p.wear);
  const sections = new Map<Shape,StockSection>();
  const pigment = new Map<Shape,number[]>();
  for (const s of d.shapes) {
    if (s.finish !== "roof" || s.type !== "RoofPlane") continue;
    const patches: Patch[] = [];
    const top = upper(s,patches);
    if (!top) continue;
    const { points, normal } = top;
    const axis = Math.abs(normal[0]) > Math.abs(normal[2]) ? 2 : 0;
    const cross = axis === 0 ? 2 : 0;
    const edge = points.map((v) => v[axis]);
    const lo = Math.min(...edge), length = Math.max(...edge) - lo;
    const width = felt ? 1.02 : p.ribPitch ?? 0.71;
    // Model adjacent sheets laid in the same work order. Draw the
    // boundaries on the standing seams even on a distant replacement;
    // never redraw a different random set of patch locations on LOD swap.
    const pieces = Math.max(1, Math.floor(length / width));
    const pitch = length / pieces;
    const bands = Math.min(22, pieces, Math.max(1,
      Math.round(length / (1.06 + 1.45*d.random(s.id+".batch")))));
    const localized = felt && p.localizedRepairs === true;
    // A felt patch is normally local work around a failed lap, not a
    // contrast band running uninterrupted to the parapet.
    const across = points.map((v) => v[cross]);
    const crossLo = Math.min(...across), crossSpan = Math.max(...across) - crossLo;
    const detail = d.level === 2 ? 1 : d.level === 1 ? 2 : 4;
    let cursor = 0;
    for (let k = 0; k < bands; k++) {
      const id = s.id+".lot"+String(k);
      const begin = cursor;
      // A lot always covers at least one sheet and leaves enough for
      // every remaining order. Jitter does not move the roof edges.
      cursor = k+1 === bands ? pieces :
        Math.min(pieces-(bands-k-1), Math.max(begin+1,
          Math.round((k+0.58+0.84*d.random(id+".width"))*pieces/bands)));
      const finish = 1 + (d.random(id)-0.5)*(0.054+0.24*patina);
      const repair = d.random(id+".repair") < p.repairs;
      const mended = localized
        ? finish * (0.78 + 0.14 * d.random(id + ".mix"))
        : felt ? 0.72-0.12*d.random(id+".mix") : 1.07+0.16*d.random(id+".mix");
      const repairStart = crossLo + crossSpan * (0.08 + 0.62 * d.random(id + ".from"));
      const repairEnd = repairStart + crossSpan * (0.12 + 0.16 * d.random(id + ".run"));
      const stride = Math.ceil((cursor-begin) / detail);
      const left = lo+pitch*begin, right = lo+pitch*cursor;
      const group = clip(clip(points,axis,left,1),axis,right,-1);
      const run = group.map((v) => v[cross]);
      const min = Math.min(...run);
      const cut = min+(Math.max(...run)-min)*(0.18+0.53*d.random(id+".cut"));
      const side = d.random(id+".edge") < 0.5 ? 1 : -1;
      for (let i = begin; i < cursor; i += stride) {
        const strip = stride === cursor-begin ? group :
          clip(clip(group,axis,lo+pitch*i,1),axis,lo+pitch*Math.min(i+stride,cursor),-1);
        if (strip.length < 3) continue;
        const lot = detail === 1 ? finish :
          finish * (0.966 + 0.068*d.random(id+".sheet"+String(i)));
        if (!repair) patches.push({points:strip,normal,lot});
        else if (localized) {
          // These convex clips partition the top plane; there is no
          // textured decal or coplanar overlay. Work zones stay fixed
          // across geometric LODs and respect the original weather seal.
          const spans = [
            { points: clip(strip,cross,repairStart,-1), lot },
            { points: clip(clip(strip,cross,repairStart,1),cross,repairEnd,-1), lot: mended },
            { points: clip(strip,cross,repairEnd,1), lot },
          ];
          for (const patch of spans)
            if (patch.points.length >= 3) patches.push({...patch,normal});
        } else {
          const patch = clip(strip,cross,cut,side);
          const original = clip(strip,cross,cut,side === 1 ? -1 : 1);
          if (patch.length >= 3) patches.push({points:patch,normal,lot:mended});
          if (original.length >= 3) patches.push({points:original,normal,lot});
        }
      }
    }
    const lots: number[] = [];
    for (const { points, lot } of patches) for (let i = 0; i < points.length; i++) lots.push(lot);
    pigment.set(s,lots);
    sections.set(s,{
      vertices: lots.length,
      indices: 3*(lots.length-2*patches.length),
      emit(_pose, patch) {
        for (const p of patches) patch(p.points, p.normal);
      },
    });
  }
  return {sections,pigment};
}
