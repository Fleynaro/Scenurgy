import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import type { Asset, Bounds, Instance, ProjectedMesh, Surface, XZ } from "../contracts";
import { boundsOf } from "../core";
import { offset, relative } from "./metric";
import type { Bench } from "./terrace";

/** Exact supplier envelope and installed world frame, after slot clearance.
 * The index is omitted for a proof-only resident outside the view crop. */
export interface ContactStock {
  readonly asset: Asset;
  readonly item: Instance;
  readonly index?: number;
}
export interface RearSward {
  /** @param x - Paving-local horizontal metres. @param z - Paving-local forward metres.
   * @returns True soil/bed height relative to the installed paving anchor. */
  readonly height: (x: number, z: number) => number;
  /** @param x - Paving-local horizontal metres. @param z - Paving-local forward metres.
   * @returns True where a tuft would protrude through the new stone courses. */
  readonly blocked: (x: number, z: number) => boolean;
}
interface RetainedYard {
  readonly paving: Instance;
  readonly grass: RearSward;
  /** Difference in world Y between the original rear terrace and native ground beneath a tree. */
  readonly orchardShift?: number;
}

const inside = (b: Bounds,x: number,z: number,epsilon=0) =>
  x >= b.min.x-epsilon && x <= b.max.x+epsilon && z >= b.min.z-epsilon && z <= b.max.z+epsilon;
const section = (b: Bounds): XZ[] => [
  b.min, {x:b.max.x,z:b.min.z}, b.max, {x:b.min.x,z:b.max.z},
];
const grow = (b: Bounds,p: number) => ({
  min:{x:b.min.x-p,z:b.min.z-p}, max:{x:b.max.x+p,z:b.max.z+p},
});

/** @param m - Actual native stock, not an inferred full-lot rectangle.
 * @returns Local horizontal bounds of its published vertex streams. */
function outline(m: ProjectedMesh): Bounds {
  let x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity;
  for(let i=0;i<m.positions.length;i+=3) {
    const x=Number(m.positions[i]), z=Number(m.positions[i+2]);
    x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);
  }
  return {min:{x:x0,z:z0},max:{x:x1,z:z1}};
}

/** @param stock - Already-installed dwelling or furniture, with its native anchor applied.
 * @param pad - Receiving surface frame. @returns A conservative legal footing envelope,
 * including asymmetric native parts and rotated provider orientation. */
function footprint(stock: ContactStock, pad: Instance): Bounds {
  return boundsOf(section(stock.asset).map(p=> {
    const world=offset(stock.item.at,stock.item.yaw,p.x,p.z);
    return relative(pad.at,pad.yaw,world);
  }));
}


/** @param home - The actual assembled dwelling. @param pad - Receiving exact paving frame.
 * @returns Only the indexed foundation slab, wing and porch deck. Bay windows,
 * rain pipes, chimney and roof eaves do not authorize a wider stone platform. */
export function groundFootprint(home: ContactStock,pad: Instance): Bounds | undefined {
  const support: XZ[] = [];
  let base=false;
  for(const mesh of home.item.meshes)for(const range of mesh.surfaces??[]) {
    if(range.part!=="base"&&range.part!=="wing.slab"&&range.part!=="porch.deck")continue;
    if(range.part==="base"&&range.indexCount>0)base=true;
    for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++) {
      const p=3*Number(mesh.indices[i]);
      const world=offset(home.item.at,home.item.yaw,Number(mesh.positions[p]),Number(mesh.positions[p+2]));
      support.push(relative(pad.at,pad.yaw,world));
    }
  }
  return base&&support.length>=4 ? boundsOf(support) : undefined;
}

/** @param pad - Native paving occurrence. @param b - Local stone course rectangle.
 * @param top - Existing house/table bearing in world metres. @param depth - Toe-to-deck metres.
 * @param part - Stable named part. @returns Opaque retaining stone with a real top
 * surface and lower edge buried in the existing sampled terrain. */
function plinth(pad: Instance,b: Bounds,top: number,depth: number,part: string): ProjectedMesh {
  const id=parseLocalId(part,"/garden-foundation");
  const box=makeBeveledBox({id,slot:id,
    size:[b.max.x-b.min.x,depth,b.max.z-b.min.z],materialScale:1,radius:0,steps:1,
    pose:{position:[(b.max.x+b.min.x)/2,top-pad.at.y-depth/2,(b.max.z+b.min.z)/2],
      rotation:[0,0,0,1]}});
  return {part,material:"terrace-retaining",stock:"stone",color:[.384,.359,.326],
    roughness:.92,metallic:0, positions:box.positions,normals:box.normals,indices:box.indices,
    surfaces:box.surfaces.map(s=>({...s,part})),
  };
}

/** @param surface - Native world-space ground and hydrography.
 * @param bench - Existing signed terrace owning this one house.
 * @param pad - Existing structural yard and unchanged approach.
 * @param house - Resolved, fitted native dwelling.
 * @param dining - Resolved optional garden table in this same owner.
 * @param orchard - Resolved optional rear tree with an ordinary ground socket.
 * @returns Wider original soil only where it was an unsupported artificial
 * level; otherwise a pair of honest stone courses under occupied footprints
 * plus the original terrain. Nothing alters a hard front strip or curb. */
export function retainedFoundation(surface: Surface,bench: Bench,pad: Instance,
  house: ContactStock | undefined,dining: ContactStock | undefined,orchard: ContactStock | undefined,
): RetainedYard | undefined {
  if(!house || !surface.bearing || pad.params?.layout!=="garden-home")return;
  // The provider emits this one full-width rear earth box before its
  // separately authored front paths, lawns and kerb. Check that contract
  // geometrically so a reordered provider can't punch out the way to a door.
  const rearIndex=pad.meshes.findIndex(m=>m.part==="lawn0"&&m.material==="garden-soil");
  const rear=pad.meshes[rearIndex];
  if(!rear)return;
  const outer=outline(rear), w=Number(pad.params.width),d=Number(pad.params.depth);
  const frontOfRear=d/2-Number(pad.params.apron)-Number(pad.params.garden);
  if(![w,d,frontOfRear].every(Number.isFinite) || Math.abs(outer.min.x+w/2)>.001 ||
      Math.abs(outer.max.x-w/2)>.001 || Math.abs(outer.min.z+d/2)>.001 ||
      Math.abs(outer.max.z-frontOfRear)>.001)return;
  const world=(x:number,z:number)=>offset(pad.at,pad.yaw,x,z);
  const bearing=(b:Bounds)=>surface.bearing?.(section(b).map(p=>world(p.x,p.z)));
  const slope=bearing(outer);
  if(!slope || slope.min<=.15 || slope.max-slope.min<.145 || bench.deck-slope.min<.27 ||
     (outer.max.x-outer.min.x)*(outer.max.z-outer.min.z)<130) return;

  // Float allowance is measured at each footprint. A compact solid is
  // authorized only where it is still within the parent envelope and shares
  // the existing door deck; no lower terrace or driveway is added here.
  const shell=groundFootprint(house,pad);
  if(!shell)return;
  const roof=grow(shell,.04);
  if(roof.min.x<outer.min.x || roof.max.x>outer.max.x || roof.min.z<outer.min.z ||
    roof.min.z>outer.max.z-3.8)return;
  // The porch deck can continue over the unchanged entrance tile;
  // don't add a second course over that actual approach.
  const houseCourse={min:roof.min,max:{x:roof.max.x,z:Math.min(roof.max.z,outer.max.z)}};
  if(houseCourse.min.x>-.98 || houseCourse.max.x<.98 ||
      houseCourse.max.z < outer.max.z-.26)return;

  const tableCourse=dining&&grow(footprint(dining,pad),.09);
  if(tableCourse && (!inside(outer,tableCourse.min.x,tableCourse.min.z) ||
      !inside(outer,tableCourse.max.x,tableCourse.max.z) ||
      (tableCourse.min.x<=houseCourse.max.x && tableCourse.max.x>=houseCourse.min.x &&
       tableCourse.min.z<=houseCourse.max.z && tableCourse.max.z>=houseCourse.min.z)))return;
  const keep=[houseCourse,...(tableCourse?[tableCourse]:[])];
  const naturalArea=(outer.max.x-outer.min.x)*(outer.max.z-outer.min.z);
  const keptArea=keep.reduce((n,b)=>n+(b.max.x-b.min.x)*(b.max.z-b.min.z),0);
  if(keptArea > .73*naturalArea)return;
  const support=keep.map((b,i)=>{
    const part=i===0?"retained-house-footing":"retained-table-patio";
    const field=bearing(b);
    if(!field || field.min <= .15 || bench.deck-field.max<.057 ||
       bench.deck-field.min>1.55)return;
    return plinth(pad,b,bench.deck,bench.deck-field.min+.125,part);
  });
  if(support.some(m=>!m))return;

  // The rear fencing/tree function is keyed in world metres. Keep exact
  // native primitives on retained stone, but transplant the existing
  // root socket to native soil when the ornamental fill is removed.
  let orchardShift: number|undefined;
  if(orchard){
    const p=relative(pad.at,pad.yaw,orchard.item.at);
    if(inside(outer,p.x,p.z) && !keep.some(b=>inside(b,p.x,p.z))){
      if(surface.waterAt(orchard.item.at)!==undefined)return;
      orchardShift=surface.groundAt(orchard.item.at)-bench.deck;
    }
  }
  return {
    paving:{...pad,meshes:pad.meshes.flatMap((m,i)=>i===rearIndex ? support.flatMap(s=>s?[s]:[]) : [m])},
    grass:{
      height:(x,z)=>inside(outer,x,z)&&!keep.some(b=>inside(b,x,z))
        ? surface.groundAt(world(x,z))-pad.at.y
        : NaN, // Fall back to the original measured apron at unaffected addresses.
      blocked:(x,z)=>keep.some(b=>inside(b,x,z,.17)),
    },
    ...(orchardShift!==undefined&&{orchardShift}),
  };
}
