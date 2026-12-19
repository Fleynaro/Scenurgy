import { parseLocalId } from "@scenurgy/contracts";
import type { ProjectedMesh, ResolveRequest, XZ } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

export const lowerWalkLayout="lower-riverwalk";
type Band=readonly [number,number,number,number,number,number];
export type LowerWalkSection={left:XZ;right:XZ;y:number;base:number};

/** @param anchor - Signed slot origin. @param y - Actual upper joint.
 * @param rows - Surveyed footway and bearing. @returns Only millimetre-safe
 * local physical controls, not original terrain or large paint bitmaps. */
export function lowerWalkControls(anchor:XZ,y:number,rows:readonly LowerWalkSection[]) {
  const local=(n:number)=>Math.round(n*1e5)/1e5;
  return {layout:lowerWalkLayout,sections:JSON.stringify(rows.map(r=>[
    local(r.left.x-anchor.x),local(r.left.z-anchor.z),local(r.right.x-anchor.x),
    local(r.right.z-anchor.z),local(r.y-y),local(r.base-y),
  ]))};
}

/** @returns One paved draw with a lower retaining heel. This appearance
 * consumes the survey once; the foreground LODs never 'simplify'
 * by moving the actual joints or changing the longitudinal grades. */
export function lowerRiverPaving(r:ResolveRequest) {
  const encoded=r.params?.sections, context=r.context;
  if(r.strictEra==="medieval" || !context || context.region!=="russia" ||
    (context.era && context.era!=="modern") || (context.riverfront??0)<.45 ||
    typeof encoded!=="string" || encoded.length>2800 ||
    Object.keys(r.params??{}).some(k=>k!=="layout" && k!=="sections"))
    return rejection(r,"unsupported","Invalid surveyed lower waterfront course");
  let raw:unknown;
  try {raw=JSON.parse(encoded);} catch {return rejection(r,"unsupported","Unreadable waterfront sections");}
  if(!Array.isArray(raw) || raw.length<16 || raw.length>31 || raw.some(row=>!Array.isArray(row)||row.length!==6 ||
    row.some((n,k)=>typeof n!=="number"||!Number.isFinite(n)||Math.abs(n)>(k<4?39:3))))
    return rejection(r,"unsupported","Out-of-envelope waterfront section");
  const rows=raw as Band[];
  const p:number[]=[], ix:number[]=[], colors:number[]=[], normals:number[]=[];
  const surfaceParts:NonNullable<ProjectedMesh["surfaces"]>[number][]=[];
  const mix=(line:Band,t:number)=>[line[0]*(1-t)+line[2]*t,line[1]*(1-t)+line[3]*t] as const;
  const stamp=(x:number,y:number,z:number,rgb:readonly [number,number,number],nx=0,ny=1,nz=0)=>{
    p.push(x,y,z);colors.push(...rgb,1);normals.push(nx,ny,nz);
  };
  for(let i=0;i<rows.length;i++){
    const s=rows[i], prev=rows[i-1];
    if(!s || s[4]+1e-5<s[5] || s[4]-s[5]>.877 ||
       Math.hypot(s[0]-s[2],s[1]-s[3])<1.88)return rejection(r,"unsupported","Narrow or unsupported bank paving");
    if(prev) {
      const span=Math.min(Math.hypot(s[0]-prev[0],s[1]-prev[1]),Math.hypot(s[2]-prev[2],s[3]-prev[3]));
      const dx=(s[0]+s[2]-prev[0]-prev[2])/2,dz=(s[1]+s[3]-prev[1]-prev[3])/2;
      if(span<.2 || span>2.71 || Math.abs(s[4]-prev[4])>span*.085+.00025 ||
         (s[0]-prev[0])*dx+(s[1]-prev[1])*dz<=0 ||
         (s[2]-prev[2])*dx+(s[3]-prev[3])*dz<=0)
        return rejection(r,"unsupported","Fold or steep waterfront section");
    }
  }
  const register=(name:string, first:number)=>{
    const part=parseLocalId(name,"/paving");
    surfaceParts.push({part,slot:part,firstIndex:first,indexCount:ix.length-first});
  };
  // Two narrow dressed stone edgings share the contact sheet and its
  // seam. Warm aggregate in the centre keeps it distinct from asphalt.
  const tone=[[.52,.51,.47],[.72,.68,.59],[.64,.58,.49],[.51,.49,.43]] as const;
  for(let i=0;i<rows.length;i++){
    const s=rows[i];if(!s)continue;
    for(const [k,t] of [0,.064,.936,1].entries()){
      const [x,z]=mix(s,t);
      const low=rows[Math.max(0,i-1)]??s, high=rows[Math.min(rows.length-1,i+1)]??s;
      const dx=(high[0]+high[2]-low[0]-low[2])/2,dz=(high[1]+high[3]-low[1]-low[3])/2;
      const span=Math.max(.001,Math.hypot(dx,dz)),grade=(high[4]-low[4])/span;
      const scale=1/Math.hypot(1,grade);
      stamp(x,s[4],z,tone[k]??tone[0],-dx/span*grade*scale,scale,-dz/span*grade*scale);
    }
    const a=4*i-4,b=a+4;
    if(i>0)for(let k=0;k<3;k++) {
      // Upward CCW winding in the XZ plan.
      ix.push(a+k,b+k,a+k+1,a+k+1,b+k,b+k+1);
    }
  }
  register("lower-quay.walk",0);
  const heel=ix.length;
  for(const sign of [-1,1]){
    const start=p.length/3;
    for(let i=0;i<rows.length;i++){
      const s=rows[i];if(!s)continue;
      const right=sign>0, x=s[right?2:0], z=s[right?3:1];
      const width=Math.hypot(s[2]-s[0],s[3]-s[1]), nx=sign*(s[2]-s[0])/width, nz=sign*(s[3]-s[1])/width;
      stamp(x,s[4],z,[.516,.514,.473],nx,0,nz);
      stamp(x,s[5],z,[.345,.342,.32],nx,0,nz);
      if(!i)continue;
      const a=start+2*i-2,b=a+2;
      if(right)ix.push(a,b,a+1,b,b+1,a+1);
      else ix.push(a,a+1,b,b,a+1,b+1);
    }
  }
  // Close the public turning end to the surveyed natural bed. Do not put
  // a vertical face over the flush shared approach at the other end.
  const tip=rows.at(-1), before=rows.at(-2);
  if(tip&&before) {
    const x=(tip[0]+tip[2]-before[0]-before[2])/2,z=(tip[1]+tip[3]-before[1]-before[3])/2;
    const length=Math.hypot(x,z);
    if(length>.1) {
      const n=p.length/3, nx=x/length,nz=z/length;
      stamp(tip[0],tip[4],tip[1],[.516,.514,.473],nx,0,nz);
      stamp(tip[0],tip[5],tip[1],[.345,.342,.32],nx,0,nz);
      stamp(tip[2],tip[4],tip[3],[.516,.514,.473],nx,0,nz);
      stamp(tip[2],tip[5],tip[3],[.345,.342,.32],nx,0,nz);
      ix.push(n,n+1,n+2,n+2,n+1,n+3);
    }
  }
  register("lower-quay.heel",heel);
  const part=parseLocalId("lower-quay","/paving");
  return assetResult(r,"base.public-paving",{layout:lowerWalkLayout,sections:encoded},[{
    part,material:"paving", stock:"paving",color:[1,1,1],roughness:.89, metallic:0,
    positions:new Float32Array(p),indices:new Uint16Array(ix),colors:new Float32Array(colors),
    normals:new Float32Array(normals),surfaces:surfaceParts,
  }],0,{x:0,y:0,z:0});
}
