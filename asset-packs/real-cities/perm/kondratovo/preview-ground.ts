import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { PlanPoint } from "./coords";
/** The source street is a short crop, while a complete house can span two tiles.
 * This *presentation* plinth supports every returned component without inventing a
 * surveyed lawn, driveway, or new neighboring chunk. Its neutral colour and inspector
 * identity deliberately differ from the actual mapped surfaces above it. */
export function neutralPreviewGround(meshes:readonly GalleryMesh[]):GalleryMesh {
 let west=Infinity,east=-Infinity,north=-Infinity,south=Infinity;
 for (const mesh of meshes){ if(mesh.background) continue;
   for(let i=0;i<mesh.positions.length;i+=3){const x=mesh.positions[i]!,z=mesh.positions[i+2]!;
    west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,z);north=Math.max(north,z);}
 }
 if(!Number.isFinite(west))throw Error("Cannot support an empty survey");
 // Orthogonal measurement board. Four metres of margin keep isolated walls from
 // touching its cut edge. It is not a real fence, curb or mapped land-use boundary.
 const pad=4,top=-.058,bottom=-.36,ps:PlanPoint[]=[[west-pad,south-pad],[west-pad,north+pad],
  [east+pad,north+pad],[east+pad,south-pad]];
 const positions:number[]=[],normals:number[]=[],indices:number[]=[];
 const triangle=(a:PlanPoint,b:PlanPoint,c:PlanPoint,ya:number,yb:number,yc:number,n:readonly number[])=>{
  const offset=positions.length/3;positions.push(a[0],ya,a[1],b[0],yb,b[1],c[0],yc,c[1]);normals.push(...n,...n,...n);indices.push(offset,offset+1,offset+2);
 };
 triangle(ps[0]!,ps[1]!,ps[2]!,top,top,top,[0,1,0]);triangle(ps[0]!,ps[2]!,ps[3]!,top,top,top,[0,1,0]);
 const faces=[[-1,0,0],[0,0,1],[1,0,0],[0,0,-1]] as const;
 for(let i=0;i<4;i++){const a=ps[i]!,b=ps[(i+1)%4]!,n=faces[i]!;triangle(a,b,a,top,top,bottom,n);triangle(b,b,a,top,bottom,bottom,n);}
 return {part:"preview/unsurveyed-support",material:"map-preview-neutral",color:[.47,.454,.408],roughness:1,metallic:0,
   positions:new Float32Array(positions),normals:new Float32Array(normals),indices:new Uint16Array(indices)};
}
