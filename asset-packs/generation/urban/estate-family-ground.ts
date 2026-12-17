import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Asset, PageInput } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult } from "../resolver/assets";
import type { FamilyBox } from "./estate-family-kit";
import type { Slot } from "./pockets";

const turfRise=.035, bankRise=.23, rampRun=2.85;
type Tint=readonly[number,number,number];
const profiles={
  path:[.405,.398,.358], play:[.355,.30,.218], sand:[.58,.485,.328], quiet:[.462,.437,.382],
} as const;

/** @param outward Distance from pavement outer edge, in metres.
 * @returns The graded walk surface above the surveyed common site datum. A
 * 1:14.6 slope enters a shallow inset play garden, not a second raised kerb. */
export function familyPavingHeight(outward:number):number{
  return bankRise+(turfRise-bankRise)*Math.min(1,Math.max(0,outward/rampRun));
}

/** @param slot Approved, yaw-aligned paving fragment.
 * @param stock Admitted native public paving and its identifying contract.
 * @param box Physical bounds in the outward-oriented leisure flank.
 * @param network Other floor fragments including the actual walking bank.
 * @param hand Mirror local X on a left flank. @param bank Outside X of footway.
 * @param input Surface detail/seed/owner request. @param settle Signed
 * difference between the parcel datum and the actual stock pivot terrain.
 * @returns Re-measured floor; fall back as a complete group on failure.
 * Rounding is restricted to exposed corners. Shared contacts remain
 * identical across adjoining floor materials, cut tiles, LODs and pages. */
export function familyGroundCourse(slot:Slot,stock:Asset,box:FamilyBox,network:readonly FamilyBox[],hand:number,
    bank:number,input:PageInput,settle:number):Asset|undefined{
  const w=box.x1-box.x0,d=box.z1-box.z0,cx=(box.x1+box.x0)/2,cz=(box.z1+box.z0)/2;
  const signed=slot.id.includes("yard-play")||slot.id.includes("kit-floor-swing")||slot.id.includes("kit-floor-slide");
  const sand=slot.id.includes("kit-floor-sand"),quiet=slot.id.includes("quiet")||slot.id.endsWith("yard-rest");
  const kind=signed?"play":sand?"sand":quiet?"quiet":"path",tint:Tint=profiles[kind];
  const id=parseLocalId("estate-ground-"+kind,"/estate-family-ground"),phase=dice(input.map.seed,slot.id)*6.283185;
  const eps=1e-5, rMax=Math.min(w*.22,d*.22,kind==="play"?.92:kind==="path"?.40:.70);
  const corners:{x:number;z:number;r:number}[]=[];
  for(const x of [box.x0,box.x1])for(const z of [box.z0,box.z1]){
    // A corner beside a connected strip is never rounded through the
    // attachment. Set the radius by distance to the nearest contact, not
    // by whether some unrelated interval elsewhere shares the same line.
    let room=rMax*(.72+.28*dice(input.map.seed,slot.id+":"+String(corners.length)));
    for(const n of network){
      if(n===box)continue;
      const gapX=Math.max(n.x0-x,0,x-n.x1),gapZ=Math.max(n.z0-z,0,z-n.z1);
      room=Math.min(room,Math.max(gapX,gapZ));
    }
    corners.push({x,z,r:room<.045?0:room});
  }
  const positions:number[]=[],indices:number[]=[],normals:number[]=[],colors:number[]=[];
  const clamp=(a:number)=>Math.max(0,Math.min(1,a));
  const vert=(x:number,y:number,z:number,nx:number,ny:number,nz:number,color:Tint)=>{
    const idx=positions.length/3,n=Math.hypot(nx,ny,nz);
    positions.push(hand*(x-cx),y+settle,z-cz);normals.push(nx*hand/n,ny/n,nz/n);
    colors.push(color[0],color[1],color[2],1);return idx;
  };
  const gravel:Tint=[.41,.387,.285],subbase:Tint=[.332,.315,.243];
  const pigment=(x:number,z:number):Tint=>{
    const wav=.5+.5*Math.sin(x*1.12+z*.83+phase)*Math.cos(z*.63-phase);
    const verge=clamp(.65-2*Math.min(...network.filter(n=>n!==box).map(n=>
      Math.hypot(Math.max(n.x0-x,0,x-n.x1),Math.max(n.z0-z,0,z-n.z1)))));
    const edge=clamp(1-Math.min(x-box.x0,box.x1-x,z-box.z0,box.z1-z)/.6);
    const k=(.10+.37*edge)*(1-verge)*(.58+.42*wav),l=.96+.08*wav;
    return [(tint[0]*(1-k)+gravel[0]*k)*l,(tint[1]*(1-k)+gravel[1]*k)*l,(tint[2]*(1-k)+gravel[2]*k)*l];
  };
  // Keep ramp breaks at precisely the same absolute X on every adjacent
  // fragment. Rounded shoulders do not shift or narrow the entry contact.
  const xs=[box.x0,box.x1,cx,...[bank,bank+rampRun].filter(v=>v>box.x0+eps&&v<box.x1-eps)];
  for(const c of corners)if(c.r>0){
    const sign=c.x===box.x0?1:-1;
    for(const t of [.18,.5,1])xs.push(c.x+sign*t*c.r);
  }
  const middle=xs.filter(x=>x>box.x0+.003&&x<box.x1-.003).sort((a,b)=>a-b);
  const ordered=[box.x0,...middle.filter((x,i)=>!i||x-middle[i-1]!>.003),box.x1];
  const sid=(a:number,b:number,c:number)=>{indices.push(a,hand===1?b:c,hand===1?c:b);};
  let last:number[]|undefined;
  for(const x of ordered){
    let lo=box.z0,hi=box.z1;
    for(const c of corners){
      const dx=Math.abs(x-c.x);
      if(dx>=c.r||c.r<=eps)continue;
      const inset=c.r-Math.sqrt(Math.max(0,c.r*c.r-(c.r-dx)**2));
      if(c.z===box.z0)lo=Math.max(lo,c.z+inset);else hi=Math.min(hi,c.z-inset);
    }
    const yy=familyPavingHeight(x-bank);
    const row=[lo,(lo+hi)/2,hi].map(z=>vert(x,yy,z,x>bank&&x<bank+rampRun?(bankRise-turfRise)/rampRun:0,1,0,pigment(x,z)));
    if(last)for(let k=0;k<2;k++){
      sid(last[k]!,last[k+1]!,row[k]!);sid(row[k]!,last[k+1]!,row[k+1]!);
    }
    last=row;
  }
  // Only the grounded apron mouth has a significant exposed edge. Cap the
  // free outline with compacted aggregate down into grade. Never put the
  // old 23-cm vertical rubber band around the children's equipment.
  const top=positions.length/3;
  const skirt=(a:number,b:number)=>{
    const ax=positions[3*a]!,az=positions[3*a+2]!,bx=positions[3*b]!,bz=positions[3*b+2]!;
    const normalX=hand*(bz-az),normalZ=-hand*(bx-ax), n=Math.hypot(normalX,normalZ);
    if(n<eps)return;
    const below=(idx:number)=>{const k=positions.length/3;
      positions.push(positions[idx*3]!,settle-.018,positions[idx*3+2]!);
      normals.push(normalX/n,0,normalZ/n);colors.push(...subbase,1);return k;};
    const aa=below(a),bb=below(b);sid(a,b,aa);sid(b,bb,aa);
  };
  for(let j=3;j<top;j+=3){skirt(j-3,j);skirt(j+2,j-1);}
  skirt(1,0);skirt(2,1);skirt(top-3,top-2);skirt(top-2,top-1);
  const mesh:GalleryMesh={part:id,material:"estate-inset-"+kind,stock:kind==="play"?"rubber":"paving",
    color:[1,1,1],roughness:.94,metallic:0,positions:new Float32Array(positions),normals:new Float32Array(normals),
    colors:new Float32Array(colors),indices:new Uint16Array(indices),surfaces:[{part:id,slot:id,firstIndex:0,indexCount:indices.length}]};
  const result=assetResult({id:slot.id,classId:"public-paving",seed:input.map.seed,lod:input.lod,
    maxWidth:slot.width,maxDepth:slot.depth},stock.providerId,{...stock.params,layout:"estate-inset-"+kind},[mesh],0,{x:0,y:0,z:0});
  return result.asset;
}
