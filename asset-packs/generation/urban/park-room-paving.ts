import { parseLocalId } from "@scenurgy/contracts";
import type { Asset, ResolveRequest, XZ } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

export const parkRoomMouth = "park-room-mouth";
export const roomWalkY = .23;
export type LipPoint = XZ & { readonly y: number };
const material = { material: "park-path", stock: "gravel", roughness: .93, color: [.50,.445,.386] } as const;

/** @param r - A short transverse park spur joining two already surveyed
 * levels. Its inner chain is copied from the ordered *actual native*
 * spine edge, metre by metre, rather than pretending it is a straight line.
 * @returns One supported path; no second park entrance or route mutation. */
export function parkRoomPaving(r: ResolveRequest) {
  const p = r.params, c = r.context;
  if (c?.region !== "russia" || (c.era && c.era !== "modern") || r.strictEra === "medieval" ||
      (c.parkPaths ?? 0) < .96 || (c.urbanDetail ?? 1) < .67 ||
      !p || typeof p.lip !== "string" || p.lip.length > 900 ||
      Object.keys(p).some(k => !["layout","lip","run","width"].includes(k)) ||
      typeof p.run !== "number" || !Number.isFinite(p.run) || p.run < 4.05 || p.run > 5.55 ||
      typeof p.width !== "number" || !Number.isFinite(p.width) || p.width < 2.1 || p.width > 3.6)
    return rejection(r,"unsupported","Park room requires an exact equipped public path");
  let lip: LipPoint[];
  try { lip=JSON.parse(p.lip) as LipPoint[]; }
  catch { return rejection(r,"invalid","Invalid park room edge chain"); }
  if (!Array.isArray(lip) || lip.length < 2 || lip.length > 5 ||
      lip.some((a,i)=>!a || ![a.x,a.y,a.z].every(Number.isFinite) ||
        Math.abs(a.x)>2.9 || Math.abs(a.z)>.68 || a.y<.071 || a.y>.231 ||
        i>0 && a.x-lip[i-1]!.x<.28) ||
      lip.at(-1)!.x-lip[0]!.x<1.96 ||
      lip.some(a=>Math.abs(roomWalkY-a.y)>.052*(Number(p.run)-a.z)))
    return rejection(r,"conflict","The room cannot meet both levels continuously");
  const positions:number[]=[], normals:number[]=[], triangles:number[]=[];
  const vertex=(x:number,y:number,z:number,nx:number,ny:number,nz:number)=>{
    positions.push(x,y,z);normals.push(nx,ny,nz);return positions.length/3-1;
  };
  const start=lip[0]!.x,total=lip.at(-1)!.x-start;
  const tips=lip.map(q=>({x:Number(p.width)*((q.x-start)/total-.5),z:Number(p.run),y:roomWalkY}));
  // Positive Y uses the world-space upward winding. Keep the exact two
  // side skirts and no overlapping plate/closed kerb at either seam.
  for(const [i,q] of lip.entries()){
    const t=tips[i]!;
    const a=vertex(q.x,q.y,q.z,0,1,0), b=vertex(t.x,t.y,t.z,0,1,0);
    if(i)triangles.push(a-2,b-2,a,a,b-2,b);
  }
  for(const i of [0,lip.length-1]){
    const q=lip[i]!,t=tips[i]!,side=i?1:-1;
    const a=vertex(q.x,q.y,q.z,side,0,0), b=vertex(t.x,t.y,t.z,side,0,0);
    const l=vertex(q.x,-.06,q.z,side,0,0),d=vertex(t.x,-.06,t.z,side,0,0);
    if(side<0)triangles.push(a,l,b,b,l,d);else triangles.push(a,b,l,b,d,l);
  }
  const part=parseLocalId("park-room-lip","/paving");
  return assetResult(r,"base.public-paving",p,[{
    ...material,part,positions:new Float32Array(positions),normals:new Float32Array(normals),
    indices:new Uint16Array(triangles),surfaces:[{part,slot:part,firstIndex:0,indexCount:triangles.length}],
  }],0,{x:0,y:0,z:0});
}


/** @param width - True plate width. @param depth - True plate depth.
 * @returns Thin non-driving paint on this small recreational practice
 * area, not a regulation half-court or a standalone collision floor. */
export function ballRoomMarks(width:number,depth:number):Asset["meshes"][number] {
  const positions:number[]=[], normals:number[]=[], triangles:number[]=[];
  const paint=(x:number,z:number,u:number,v:number)=>{
    const d=Math.hypot(u-x,v-z),a=(v-z)*.026/d,b=(x-u)*.026/d,n=positions.length/3;
    positions.push(x-a,roomWalkY+.003,z-b,u-a,roomWalkY+.003,v-b,u+a,roomWalkY+.003,v+b,x+a,roomWalkY+.003,z+b);
    normals.push(0,1,0,0,1,0,0,1,0,0,1,0);
    triangles.push(n,n+1,n+2,n,n+2,n+3);
  };
  const x=width/2-.68,z=depth/2-.57, rear=z-.42, key=Math.min(z-2.86,.44), half=Math.min(1.42,width*.168);
  paint(-x,-z,x,-z);paint(-x,z,-x,-z);paint(x,-z,x,z);paint(x,z,-x,z);
  paint(-half,rear,-half,key);paint(-half,key,half,key);paint(half,key,half,rear);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
    paint(-half*Math.cos(a),key-half*Math.sin(a),-half*Math.cos(b),key-half*Math.sin(b));
  }
  const part=parseLocalId("park-room-training-lines","/paving");
  return {part,material:"park-room-paint",roughness:.88,color:[.78,.759,.696],
    positions:new Float32Array(positions),normals:new Float32Array(normals),indices:new Uint16Array(triangles),
    surfaces:[{part,slot:part,firstIndex:0,indexCount:triangles.length}]};
}
