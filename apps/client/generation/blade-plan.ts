import { PAGE_SIZE } from "@scenurgy/generation-pack/authoring";
import { fields, soilPlane, type Field } from "./blade-soil";
import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";

export const TILE = 8;
export const MAX_BLADES = 4608;
type Bed = { minX: number; maxX: number; minZ: number; maxZ: number; y: number; slope?: ReturnType<typeof bearing> };
type Site = {field?: Field; owner: Instance; beds: Bed[]; avoid: Bed[]; walks: Bed[]; fences: Bed[]; radius: number; density: number};
export type BladeRoot = { gx?: number; gz?: number; owner: string; x: number; z: number; y: number; seed: number; height: number };

// No page-local random stream. The same geographic cell keeps its exact
// placements after a camera rebase or when neighbouring owners evict.
function random(k: number) {
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}

function bounds(mesh: ProjectedMesh) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, y = -Infinity;
  const p = mesh.positions;
  for (let n = 0; n < p.length; n += 3) {
    const x = Number(p[n]), z = Number(p[n + 2]);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    y = Math.max(y, Number(p[n + 1]));
  }
  return { minX, maxX, minZ, maxZ, y };
}

// A graded front garden is split at the patio and at the apron. Its
// four corners do NOT describe a bilinear surface: each half has the
// actual slope of its own rendered triangle. Derive it from the signed
// projection, never from smoothed normals on the retaining edges.
function bearing(mesh: ProjectedMesh) {
  const {positions:p, indices:i}=mesh;
  const up = [];
  for (let k=0; k<i.length; k+=3) {
    const a=3*Number(i[k]), b=3*Number(i[k+1]), h=3*Number(i[k+2]);
    const x=Number(p[a]), y=Number(p[a+1]), z=Number(p[a+2]);
    const ux=Number(p[b])-x, uy=Number(p[b+1])-y, uz=Number(p[b+2])-z;
    const vx=Number(p[h])-x, vy=Number(p[h+1])-y, vz=Number(p[h+2])-z;
    const area=uz*vx-ux*vz;
    if (!(area>1e-9)) continue;
    const du=(vy*uz-uy*vz)/area, dv=(uy*vx-vy*ux)/area;
    if (!(du*du+dv*dv<=.32**2)) continue;
    up.push({x,z,y,ux,uz,vx,vz,area,du,dv});
  }
  return up;
}

// Re-evaluate after *every* seedling displacement. A neighbouring shoot
// can land on the other half of a crown. Use world gradients for the
// template shear and the same signed local frame for containment.
function plant(bed:Bed, site:Local, u:number, v:number, root:BladeRoot) {
  if (!bed.slope) return root;
  for (const f of bed.slope) {
    const x=u-f.x, z=v-f.z;
    const a=f.vx*z-f.vz*x, b=f.uz*x-f.ux*z;
    if (a< -1e-9 || b< -1e-9 || a+b>f.area+1e-9) continue;
    root.y=site.owner.at.y+f.y+x*f.du+z*f.dv;
    root.gx=site.c*f.du+site.s*f.dv;
    root.gz=site.c*f.dv-site.s*f.du;
    return root;
  }
  // No valid upper surface here. Never float a shoot above an open cut.
  return;
}

// A sloping apartment frontage is a separate signed occurrence, with a
// different dependency suffix from a flat court. Keep the bearing and
// building association tied to this one test, not two separate guesses.
function isTerrace(owner: Instance) {
  return owner.params?.layout==="slab-court" && owner.id.endsWith(":terrace");
}

/** @param items - Only the admitted foreground, never distant stand-ins.
 * @returns Lightweight references; the actual masking is deferred until
 * the camera enters the vicinity. Respect local heat, winter and opt-outs. */
export function groundOwners(items: readonly Instance[]) {
  const sites: Site[] = [];
  let atlas: ReturnType<typeof fields> | undefined;
  for (const owner of items) {
    const shoots=Number(owner.params?.shoots);
    if (owner.classId==="grass" && owner.providerId==="generation:edge-flora" &&
        owner.params?.brush===false && shoots>0 && shoots<=1) {
      atlas ??= fields(items);
      const tx=Math.floor(owner.at.x/PAGE_SIZE)*PAGE_SIZE;
      const tz=Math.floor(owner.at.z/PAGE_SIZE)*PAGE_SIZE;
      const field=atlas.get(tx+":"+tz);
      if (field) sites.push({owner,beds:[],avoid:[],walks:[],fences:[],density:shoots,radius:1.87,field});
      continue;
    }
    const layout=owner.params?.layout;
    if (owner.classId !== "public-paving" ||
        (layout!=="garden-home" && layout!=="slab-court")) continue;
    // Only explicitly signed soil. A retaining platform or kerb isn't
    // turf merely because it overlaps the plot in plan view.
    if (layout==="slab-court" && (owner.providerId!=="base.public-paving" ||
        owner.context?.region!=="russia" || (owner.context.era && owner.context.era!=="modern") ||
        owner.context.density===0)) continue;
    const ctx = owner.context, density = Math.min(ctx?.urbanDetail ?? 1, ctx?.plantCover ?? 1);
    if (!density || ctx?.winter || (ctx?.snow ?? 0) > 0) continue;
    const beds = owner.meshes.filter(m => m.groundProfile === "sod").map(mesh => {
      const bed: Bed = bounds(mesh);
      if ((layout==="garden-home" && owner.params?.landing) || isTerrace(owner)) bed.slope=bearing(mesh);
      return bed;
    });
    if (!beds.length) continue;
    const radius = Math.hypot(Number(owner.params?.width), Number(owner.params?.depth)) / 2;
    const avoid: Bed[] = [];
    sites.push({ owner, beds, avoid, radius, density, walks: [], fences: [] });
  }
  sites.sort((a,b) => a.owner.id < b.owner.id ? -1 : a.owner.id === b.owner.id ? 0 : 1);
  return sites;
}

// Complete front strip, garage bay, entrance and patio are hard exclusions.
// Use the exact reported positions of host plants and family furniture, not
// a second random roll. All local axes follow the surveyed road bearing.
function exclusions(site: Site, items: readonly Instance[]) {
  const {owner, avoid} = site;
  if (avoid.length) return;
  // Measure the actual pavement, including the side drive if present.
  // An invisible limit between adjacent lawns is not a clipping line.
  for (const mesh of owner.meshes) {
    if (mesh.material === "paving" || mesh.material === "paving-edge") site.walks.push(bounds(mesh));
  }
  const buildingID = owner.id.slice(0, isTerrace(owner) ? -":terrace".length : -":paving".length);
  const root = buildingID + ":";
  const c = Math.cos(owner.yaw), s = Math.sin(owner.yaw);
  let house = false;
  const court=owner.params?.layout==="slab-court";
  for (const other of items) {
    if (court && other.classId==="entry-path-light") {
      // Entry lamps have independent spatial ownership, not a house ID
      // suffix. Protect the entire 47 cm fixture plus the leaf reach.
      const dx=other.at.x-owner.at.x, dz=other.at.z-owner.at.z;
      if (dx*dx+dz*dz>(site.radius+.5)**2) continue;
      const u=c*dx-s*dz, v=s*dx+c*dz;
      avoid.push({minX:u-.235,maxX:u+.235,minZ:v-.235,maxZ:v+.235,y:0});
      continue;
    }
    if (other === owner || (other.id !== buildingID && !other.id.startsWith(root))) continue;
    if (other.classId === "grass") {
      // Panel fans are the stationary, taller parts of this same lawn.
      // Unlike garden hedges they contain no woody rows.
      if (court) continue;
      // The sward provider owns low clipped hedges inside the lawn,
      // not separate furniture. Keep the two possible hedge rows clear.
      const depth=Number(owner.params?.depth)/2, front=depth-Number(owner.params?.apron);
      avoid.push({minX:-site.radius,maxX:site.radius,minZ:-depth,maxZ:-depth+1.18,y:0},
        {minX:-site.radius,maxX:site.radius,minZ:front-1.99,maxZ:front-1.02,y:0});
      continue;
    }
    const dx = other.at.x - owner.at.x, dz = other.at.z - owner.at.z;
    const x = c * dx - s * dz, z = s * dx + c * dz;
    if (other.classId === "tree") {
      // Grass under a crown is natural; not inside a trunk or large roots.
      avoid.push({minX:x-.59, maxX:x+.59, minZ:z-.59, maxZ:z+.59, y:0});
      continue;
    }
    // The surveyed house may be narrower than the planner's maximum;
    // attached wings, shifted roofs and detached garages are all real.
    // Use each sibling's own orientation, never the road's axis-aligned box.
    const turn = other.yaw - owner.yaw, cos = Math.cos(turn), sin = Math.sin(turn);
    const main = other.id === buildingID;
    const deck = owner.at.y + Number(owner.params?.rise);
    // Do not reserve a roof-wide rectangle out to the toe of the stairs.
    // Split the main volume from ground-level steps, eaves and garage.
    // For a single mesh containing multiple parts, envelope the points
    // behind the porch line separately from its protruding low end.
    const front = Number(owner.params?.depth)/2 - Number(owner.params?.apron) -
      Number(owner.params?.garden);
    const blank = () => ({minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,y:0});
    const block=blank(), porch=blank();
    for (const mesh of other.meshes) {
      const p=mesh.positions;
      for(let i=0; i<p.length; i+=3) {
        const u=Number(p[i]), v=Number(p[i+2]);
        const px=x+cos*u+sin*v, pz=z-sin*u+cos*v;
        const toe = main && pz>front+.02;
        if (toe && other.at.y+Number(p[i+1]) > deck+.55) continue;
        const part = toe ? porch : block;
        part.minX=Math.min(part.minX,px);
        part.maxX=Math.max(part.maxX,px);
        part.minZ=Math.min(part.minZ,pz);
        part.maxZ=Math.max(part.maxZ,pz);
      }
    }
    if (block.minX > block.maxX) continue;
    if (main) {
      house = true;
      block.maxZ = Math.max(block.maxZ, front+.02);
    }
    avoid.push(block);
    if (other.classId === "fence") site.fences.push(block);
    if (porch.minX <= porch.maxX) {
      porch.minZ=front-.02;
      avoid.push(porch);
    }
  }
  // Cropped dependency: a garden cap can extend farther than its house.
  // Don't take a missing footprint to mean that the entire lot is empty.
  if (!house) avoid.push(...site.beds);
}
const covers = (b: Bed, x: number, z: number, inset: number) =>
  x > b.minX+inset && x < b.maxX-inset && z > b.minZ+inset && z < b.maxZ-inset;

type Local = Site & { c: number; s: number };

const saturate = (x: number) => Math.max(0,Math.min(1,x));

// Clearance in the same oriented frame as the occupied rectangles.
// Max-norm is conservative at a corner and cheaper than a projection
// onto every edge. This falloff never loosens the hard safety mask.
function border(items: Bed[], u: number, v: number, span: number) {
  let gap = span;
  for (const b of items) gap = Math.min(gap,Math.max(b.minX-u,u-b.maxX,b.minZ-v,v-b.maxZ));
  return saturate((span-gap)/(span-.14));
}

// Smooth interpolation in absolute space. Never seed by page, road,
// or bed: joining plots must not reveal a mowing line across the seam.
// Rotate each scale differently before sampling, so the grid of corners
// cannot line up with the frustum, paving, or another band of shoots.
function variations(seed: number, x: number, z: number) {
  const a=Math.floor(x), b=Math.floor(z), u=x-a, v=z-b;
  const fx=u*u*(3-2*u), fz=v*v*(3-2*v);
  const l=seed ^ Math.imul(a,7235213), r=seed ^ Math.imul(a+1,7235213);
  const n=Math.imul(b,4310999), s=Math.imul(b+1,4310999);
  return ((1-fx)*random(l^n)+fx*random(r^n))*(1-fz) +
    ((1-fx)*random(l^s)+fx*random(r^s))*fz - .5;
}

// Combine a small stand, a broken edge and independently varying vigour.
// Do not scale the probability by height: a well-mown patch can still
// have many shoots, and the odd uncut blade survives on worn soil.
function grow(site: Local,u: number,v: number,x: number,z: number,seed: number,die: number,id: number) {
  const mass = variations(seed ^ 0x752b43ac,1.03*x+.47*z,.94*z-.55*x);
  const fringe = variations(seed ^ 0x31f64bd2,2.21*x-1.86*z,2.11*z+1.45*x);
  const mown = border(site.walks,u,v,.76);
  const shelter = border(site.fences,u,v,1.14)*(1-mown);
  const cover = saturate(.205+2.9*mass+1.31*fringe+.34*shelter-.15*mown);
  if (die >= .068+.909*cover) return 0;
  const growth = saturate(.49+1.43*variations(seed ^ 0x488d875e,.65*x-.33*z,.78*z+.45*x)
    +.37*fringe+.23*shelter);
  const shoot = .066+.12*growth+.071*random(id+3)+.031*shelter;
  const height=.047+(shoot-.047)*(1-.91*mown);
  // Municipal lawns have a shorter cut but keep distinct lush and worn
  // areas. Even the longest stem remains below the footpath lights.
  return site.owner.params?.layout==="slab-court" ? Math.max(.043,.56*height) : height;
}
const blocked = (local: Local, x: number, z: number) => {
  for (const b of local.avoid) if (covers(b,x,z,-.135)) return true;
  return false;
};

// A parcel seam is not a mowing line. A cluster can cross it only when
// there really is an adjacent, same-height, same-bearing patch underneath
// its entire reach. Never cross a differently graded lot, gate or kerb.
function sharedSide(local: Local[], site: Local, bed: Bed, u: number, v: number) {
  if (bed.slope || v<=bed.minZ+.137 || v>=bed.maxZ-.137) return false;
  const right = u>bed.maxX-.137;
  for (const other of local) {
    if (Math.abs(site.owner.yaw-other.owner.yaw)>1e-7) continue;
    const dx=site.owner.at.x-other.owner.at.x, dz=site.owner.at.z-other.owner.at.z;
    const du=site.c*dx-site.s*dz, dv=site.s*dx+site.c*dz;
    for (const neighbour of other.beds) {
      if (neighbour.slope || neighbour===bed || Math.abs((other.owner.at.y+neighbour.y)-(site.owner.at.y+bed.y))>.001) continue;
      const gap = right ? bed.maxX+du-neighbour.minX : bed.minX+du-neighbour.maxX;
      if (Math.abs(gap)>.0001 || neighbour.maxX-neighbour.minX<.28 ||
        v+dv<=neighbour.minZ+.137 || v+dv>=neighbour.maxZ-.137) continue;
      if (!blocked(other,u+du,v+dv)) return true;
    }
  }
  return false;
}

/**
 * Let neighbouring roots green up together even across a verge boundary.
 * @param seed - Immutable map seed, not a local nursery index.
 * @param x - Signed world X in metres. @param z - Signed world Z in metres.
 * @returns Independent height multiplier. A mown swathe can still be dense;
 * the old .066–.257 m stem range stays within .045–.34 m after modulation.
 */
function wildHeight(seed: number, x: number, z: number) {
  const phase = variations(seed ^ 0x2a667e35, .29*x + .17*z, .41*z - .16*x);
  return .69 + .63 * saturate(.52 + 2.3*phase);
}

/**
 * @param parent - One admitted terrain tuft, never a plot or a second runner.
 * @param site - Its exact vegetation permit and owner coordinates.
 * @param seed - Map seed shared by the shrub belt, not a page-local stream.
 * @param x0 - Absolute tile west edge in metres.
 * @param z0 - Absolute tile south edge in metres.
 * @returns One younger tuft, or none. The larger patches alternate with
 * short breaks across the prevailing grain rather than growing a ring
 * around every crown. A runner may not borrow a neighbour's permission.
 */
function spreadRunner(parent: BladeRoot, site: Local, seed: number, x0: number, z0: number) {
  if (!site.field) return;
  const id = parent.seed ^ 0x73ae019d;
  // Patch scale differs from the cut above and the sub-metre parent scatter.
  const patch = variations(seed ^ 0x483a39cd, .49*parent.x - .21*parent.z, .34*parent.z + .16*parent.x);
  const abundance = saturate(.56 + 2.25*patch);
  if (random(id) >= site.density * abundance) return;
  const angle = 2*Math.PI*random(id + 1), span = .075 + .117*random(id + 2);
  const x = parent.x + Math.cos(angle)*span, z = parent.z + Math.sin(angle)*span;
  if (x < x0 || x >= x0 + TILE || z < z0 || z >= z0 + TILE) return;
  const dx = x - site.owner.at.x, dz = z - site.owner.at.z;
  const reach = (dx*dx + dz*dz) / (site.radius*site.radius);
  // Never dilate the 1.87 m footprint; let dense swathes reach farther
  // into its feathered rim than sparse ones. Keep the 2.04 m exclusion.
  if (random(id + 3) >= (1 - reach) * (1.3 + 2.1*abundance)) return;
  // Height and slope from the parent are not a valid plane on the other
  // side of a triangle diagonal, at a bank or above a native cut-out.
  const soil = soilPlane(site.field, x, z);
  if (!soil) return;
  const height = Math.max(.044, parent.height * (.63 + .35*random(id + 4)));
  return {x, z, ...soil, height, owner: parent.owner, seed: id};
}

/** @param sites - Approved turf rectangles; buildings have no permission.
 * @param items - Same admitted owner list. @param seed - Map seed.
 * @param tx - Absolute tile column. @param tz - Absolute tile row.
 * @returns At most 768 tufts. Rotate the order through every cell before
 * clipping the quota so a crowded tile has no straight cut at its centre. */
export function* stageRoots(sites: Site[], items: readonly Instance[], seed: number, tx: number, tz: number) {
  const x0 = tx * TILE, z0 = tz * TILE;
  const local = sites.filter(s => Math.hypot(s.owner.at.x-x0-TILE/2, s.owner.at.z-z0-TILE/2)
    <= s.radius + TILE * Math.SQRT1_2 + .14).map(site => {
    if (!site.field) exclusions(site, items);
    return {...site, c: Math.cos(site.owner.yaw), s: Math.sin(site.owner.yaw)};
  });
  const roots: BladeRoot[] = [];
  // Native primary shoots and the original garden plan own the quota
  // first. Fill spare transforms without displacing either or submitting
  // any new draw: a runner can only live in its parent's occupied tile.
  const runners: BladeRoot[] = [];
  const quota = MAX_BLADES / 6;
  if (!local.length) return roots;
  const address = seed ^ Math.imul(tx, 5918261) ^ Math.imul(tz, 3279583);
  for (let k = 0; k < 2304 && roots.length < quota; k++) {
    if (k % 128 === 0) yield;
    const cell = ((address >>> 0) + k * 397) % 2304;
    const id = address ^ Math.imul(cell, 0x9e3779b1);
    const x = x0 + (cell % 48 + random(id)) * TILE/48;
    const z = z0 + (Math.floor(cell/48) + random(id + 1)) * TILE/48;
    const die = random(id + 2);
    for (const candidate of local) {
      const { owner, beds, c, s, density } = candidate;
      if (die >= density) continue;
      const dx = x-owner.at.x, dz = z-owner.at.z;
      if (candidate.field) {
        // Respect the signed 2.04 m native envelope even at its outermost
        // tip. The growth falloff is intentionally patchy, not another
        // uniformly planted square around each grass card.
        const reach = (dx*dx+dz*dz)/(candidate.radius*candidate.radius);
        if (reach>=1) continue;
        const exposed = saturate((1-reach)*1.8);
        const height = grow(candidate,dx,dz,x,z,seed,die/(density*exposed),id);
        if (height<=0) continue;
        const top=soilPlane(candidate.field,x,z);
        if (!top) continue;
        const primary = {x,z,...top,seed:id,owner:owner.id,height: height*wildHeight(seed,x,z)};
        roots.push(primary);
        if (roots.length + runners.length < quota) {
          const runner = spreadRunner(primary, candidate, seed, x0, z0);
          if (runner) runners.push(runner);
        }
        break;
      }
      const u = c * dx - s * dz, v = s * dx + c * dz;
      let bed: Bed | undefined;
      for(const b of beds) if (covers(b,u,v,0)) { bed=b; break; }
      if (!bed || blocked(candidate,u,v)) continue;
      if (!covers(bed,u,v,.137) && !sharedSide(local,candidate,bed,u,v)) continue;
      const height = grow(candidate,u,v,x,z,seed,die/density,id);
      if (height === 0) continue;
      const parent = plant(bed,candidate,u,v,{x,z,y:owner.at.y+bed.y,seed:id,owner:owner.id,height});
      if (!parent) continue;
      roots.push(parent);
      // A seedling can spread sideways as well as grow upward. Redirect
      // some of the existing quota into small neighbouring shoots only
      // where soil is favourable. A fresh safety test is mandatory for
      // the displaced root. Never create another site or cross a tile.
      const sister = id ^ 0x537a7bd9;
      if (roots.length < quota && random(sister+7)<.61) {
        const angle = random(sister+8)*Math.PI*2, reach = .057+.069*random(sister+9);
        const a = reach*Math.cos(angle), b = reach*Math.sin(angle);
        const sx=x+a, sz=z+b, su=u+c*a-s*b, sv=v+s*a+c*b;
        if (sx>=x0 && sx<x0+TILE && sz>=z0 && sz<z0+TILE &&
          covers(bed,su,sv,.137) && !blocked(candidate,su,sv)) {
          const next = grow(candidate,su,sv,sx,sz,seed,.885,sister);
          if (next > 0) {
            const shoot=plant(bed,candidate,su,sv,{x:sx,z:sz,y:owner.at.y+bed.y,seed:sister,owner:owner.id,height:next});
            if (shoot) roots.push(shoot);
          }
        }
      }
      break;
    }
  }
  for (const runner of runners) {
    if (roots.length === quota) break;
    roots.push(runner);
  }
  return roots;
}

/** @param roots - Origins in absolute coordinates. @param tx - Tile X.
 * @param tz - Tile Z. @returns A six-stem template and one transform per
 * tuft. Each curved leaf uses only five vertices. The upper pair follows
 * the first third of the bend; the tip continues outward. No billboards.
 * 8 m tile residency is limited to 768 × 64 B plus 1,668 B of geometry. */
export function bladeGeometry(roots: BladeRoot[], tx: number, tz: number) {
  const n = Math.min(roots.length, MAX_BLADES/6);
  const positions = new Float32Array(90), normals = new Float32Array(90);
  const tips = new Float32Array(90), colors = new Float32Array(120);
  const indices = new Uint16Array(54), transforms = new Float32Array(n*16);
  for (let j=0; j<n; j++) {
    const tuft=roots[j];
    if (!tuft) throw Error("Invalid grass tuft count");
    const a=2*Math.PI*random(tuft.seed + 4), w=.82+.18*random(tuft.seed+5);
    const c=w*Math.cos(a), s=w*Math.sin(a);
    const t=16*j;
    transforms[t]=c;
    transforms[t+2]=-s;
    // Prevailing lean is independent of the radial blades. Horizontal
    // reach stays below .048 + .070 + .009 × 1.22 < .130 m.
    const wind=2*Math.PI*random(tuft.seed+6);
    transforms[t+4]=.009*Math.sin(wind);
    transforms[t+5]=tuft.height;
    transforms[t+6]=.009*Math.cos(wind);
    transforms[t+8]=s;
    transforms[t+10]=c;
    // Transform the full root fan, not only its pivot. Heights are
    // measured vertically from the real inclined terrain triangle.
    if (tuft.gx!==undefined && tuft.gz!==undefined) {
      transforms[t+1]=c*tuft.gx-s*tuft.gz;
      transforms[t+9]=s*tuft.gx+c*tuft.gz;
    }
    transforms[t+12]=tuft.x-tx*TILE;
    transforms[t+13]=tuft.y-.002;
    transforms[t+14]=tuft.z-tz*TILE;
    transforms[t+15]=1;
  }
  for (let j=0; j<6; j++) {
    const k=Math.imul(j+1,499943);
    const a=2*Math.PI*j/6+random(k)*.78, dx=Math.cos(a), dz=Math.sin(a);
    const r=.014+.034*random(k+1), h=.7+.52*random(k+2);
    const w=.005+.003*random(k+3), lay=.022+.048*random(k+4);
    const fresh=random(k+5);
    for (let corner=0; corner<5; corner++) {
      const t=corner<2?0:corner<4?.58:1, side=corner===4?0:corner%2===0?-1:1;
      const half=w*side*(1-.36*t), bend=t*t*lay;
      const vertex=5*j+corner, gain=.48+t*(.89+.26*fresh);
      positions.set([(r+bend)*dx+dz*half,h*t,(r+bend)*dz-dx*half],3*vertex);
      normals.set([.27*dx,.962,.27*dz],3*vertex);
      tips.set([bend*dx,h*t,bend*dz],3*vertex);
      colors.set([(.088+.079*fresh)*gain,(.159+.095*fresh)*gain,(.023+.043*fresh)*gain,1],4*vertex);
    }
    const i=j*5;
    indices.set([i,i+1,i+2,i+1,i+3,i+2,i+2,i+3,i+4],j*9);
  }
  return { positions, normals, tips, colors, indices, transforms };
}

/** @param input - Same owner grid as the streamed presenter.
 * @returns Full deterministic tile for geometry inspection off the render path. */
export function bladeRoots(...input: Parameters<typeof stageRoots>) {
  const survey = stageRoots(...input);
  for (;;) {
    const next = survey.next();
    if (next.done) return next.value;
  }
}
