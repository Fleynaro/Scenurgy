import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";

export const TILE = 8;
export const MAX_BLADES = 4608;
type Bed = { minX: number; maxX: number; minZ: number; maxZ: number; y: number };
type Site = {owner: Instance; beds: Bed[]; avoid: Bed[]; radius: number; density: number};
export type BladeRoot = { owner: string; x: number; z: number; y: number; seed: number; height: number };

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

/** @param items - Only the admitted foreground, never distant stand-ins.
 * @returns Lightweight references; the actual masking is deferred until
 * the camera enters the vicinity. Respect local heat, winter and opt-outs. */
export function groundOwners(items: readonly Instance[]) {
  const sites: Site[] = [];
  for (const owner of items) {
    if (owner.classId !== "public-paving" || owner.params?.layout !== "garden-home") continue;
    const ctx = owner.context, density = Math.min(ctx?.urbanDetail ?? 1, ctx?.plantCover ?? 1);
    if (!density || ctx?.winter || (ctx?.snow ?? 0) > 0) continue;
    const beds = owner.meshes.filter(m => m.groundProfile === "sod").map(bounds);
    if (!beds.length) continue;
    const radius = Math.hypot(Number(owner.params.width), Number(owner.params.depth)) / 2;
    const avoid: Bed[] = [];
    sites.push({ owner, beds, avoid, radius, density });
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
  const buildingID = owner.id.slice(0, -":paving".length);
  const root = buildingID + ":";
  const c = Math.cos(owner.yaw), s = Math.sin(owner.yaw);
  let house = false;
  for (const other of items) {
    if (other === owner || (other.id !== buildingID && !other.id.startsWith(root))) continue;
    if (other.classId === "grass") {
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
const blocked = (local: Local, x: number, z: number) => {
  for (const b of local.avoid) if (covers(b,x,z,-.135)) return true;
  return false;
};

// A parcel seam is not a mowing line. A cluster can cross it only when
// there really is an adjacent, same-height, same-bearing patch underneath
// its entire reach. Never cross a differently graded lot, gate or kerb.
function sharedSide(local: Local[], site: Local, bed: Bed, u: number, v: number) {
  if (v<=bed.minZ+.137 || v>=bed.maxZ-.137) return false;
  const right = u>bed.maxX-.137;
  for (const other of local) {
    if (Math.abs(site.owner.yaw-other.owner.yaw)>1e-7) continue;
    const dx=site.owner.at.x-other.owner.at.x, dz=site.owner.at.z-other.owner.at.z;
    const du=site.c*dx-site.s*dz, dv=site.s*dx+site.c*dz;
    for (const neighbour of other.beds) {
      if (neighbour===bed || Math.abs((other.owner.at.y+neighbour.y)-(site.owner.at.y+bed.y))>.001) continue;
      const gap = right ? bed.maxX+du-neighbour.minX : bed.minX+du-neighbour.maxX;
      if (Math.abs(gap)>.0001 || neighbour.maxX-neighbour.minX<.28 ||
        v+dv<=neighbour.minZ+.137 || v+dv>=neighbour.maxZ-.137) continue;
      if (!blocked(other,u+du,v+dv)) return true;
    }
  }
  return false;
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
    exclusions(site, items);
    return {...site, c: Math.cos(site.owner.yaw), s: Math.sin(site.owner.yaw)};
  });
  const roots: BladeRoot[] = [];
  if (!local.length) return roots;
  const address = seed ^ Math.imul(tx, 5918261) ^ Math.imul(tz, 3279583);
  for (let k = 0; k < 2304 && roots.length < MAX_BLADES/6; k++) {
    if (k % 256 === 0) yield;
    const cell = ((address >>> 0) + k * 397) % 2304;
    const id = address ^ Math.imul(cell, 0x9e3779b1);
    const x = x0 + (cell % 48 + random(id)) * TILE/48;
    const z = z0 + (Math.floor(cell/48) + random(id + 1)) * TILE/48;
    const drift = Math.sin(x * 1.7 - z * .8) + Math.sin(z * 2.2 + .49 * x);
    const chance = .44 + drift * .12 + .12*Math.sin(x*6.7 + z*4.5);
    const die = random(id + 2);
    for (const candidate of local) {
      const { owner, beds, c, s, density } = candidate;
      if (die >= density * chance) continue;
      const dx = x-owner.at.x, dz = z-owner.at.z;
      const u = c * dx - s * dz, v = s * dx + c * dz;
      let bed: Bed | undefined;
      for(const b of beds) if (covers(b,u,v,0)) { bed=b; break; }
      if (!bed || blocked(candidate,u,v)) continue;
      if (!covers(bed,u,v,.137) && !sharedSide(local,candidate,bed,u,v)) continue;
      roots.push({x, z, y:owner.at.y+bed.y, seed:id, owner:owner.id,
        height: (.061+.109*random(id+3)**2)*(1+.15*drift)});
      break;
    }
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
    transforms[t+12]=tuft.x-tx*TILE;
    transforms[t+13]=tuft.y-.002;
    transforms[t+14]=tuft.z-tz*TILE;
    transforms[t+15]=1;
  }
  for (let j=0; j<6; j++) {
    const k=Math.imul(j+1,499943);
    const a=2*Math.PI*j/6+random(k)*.78, dx=Math.cos(a), dz=Math.sin(a);
    const r=.014+.034*random(k+1), h=.7+.52*random(k+2);
    const w=.004+.002*random(k+3), lay=.022+.048*random(k+4);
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
