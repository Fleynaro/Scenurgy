import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {nativePoint,type StageCamera} from "../native-frame";
/** Project every corner into the actual oblique frustum, instead of scaling an
 * arbitrary diagonal. Nearly north-up, so a user can recognise the red map scope.
 * Preserve breathing space at common desktop, tablet and the saved QA aspect. */
export function districtOverview(board:GalleryMesh):StageCamera{
 const xs:number[]=[],zs:number[]=[];for(let i=0;i<board.positions.length;i+=3){xs.push(board.positions[i]!);zs.push(board.positions[i+2]!);}
 const xmin=Math.min(...xs),xmax=Math.max(...xs),zmin=Math.min(...zs),zmax=Math.max(...zs);
 const x=(xmin+xmax)*.5,z=(zmin+zmax)*.5,y=9,fov=.80,aspect=1.42,margin=.91;
 const h=Math.hypot(.19,.94,.51),v=[-.19/h,.94/h,-.51/h] as const,hl=Math.hypot(v[0],v[2]),right=[-v[2]/hl,0,v[0]/hl] as const,
 up=[-v[0]*v[1]/hl,hl,-v[2]*v[1]/hl] as const;
 let distance=50;for(const X of [xmin,xmax])for(const Z of [zmin,zmax])for(const Y of [-.36,55]){
 const dx=X-x,dy=Y-y,dz=Z-z,depth=dx*v[0]+dy*v[1]+dz*v[2],vx=Math.abs(dx*right[0]+dz*right[2]),vy=Math.abs(dx*up[0]+dy*up[1]+dz*up[2]);
 distance=Math.max(distance,depth+vx/(Math.tan(fov/2)*aspect*margin),depth+vy/(Math.tan(fov/2)*margin));
 }
 return [...nativePoint([x+v[0]*distance,y+v[1]*distance,z+v[2]*distance]),...nativePoint([x,y,z]),fov];
}
