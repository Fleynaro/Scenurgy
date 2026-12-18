import type { GalleryMesh, GalleryModel, GalleryStage } from "@scenurgy/asset-sdk";
export type StageCamera = NonNullable<GalleryStage["camera"]>;
type Triplet = readonly [number,number,number];
/** The archive is east/up/north: its horizontal coordinates are right on a north-up map but its
 * XYZ basis is LEFT-handed. Babylon Models is right-handed: convert to east/up/SOUTH exactly once.
 * A camera pointed at true north then sees east to its RIGHT. Fold the same change into normals and
 * CCW triangle winding. All source IDs, survey coordinates, archive orientations and metre units stay untouched. */
export function nativePoint([east,up,north]: Triplet): Triplet {return [east,up,-north];}
/** Heading is clockwise from geographic north. The result is a unit direction in the native scene,
 * avoiding sign ambiguities when consumers instantiate a car at a virtual parking marker. */
export function nativeHeading(yawDegrees:number):Triplet {
 const a=yawDegrees*Math.PI/180;return [Math.sin(a),0,-Math.cos(a)];
}
export function cameraFromSurvey(east:number,eyeHeight:number,north:number,yaw:number,pitch:number,hFov:number,aspect:number):StageCamera {
 const a=yaw*Math.PI/180,t=pitch*Math.PI/180,d=20;
 const eye=nativePoint([east,eyeHeight,north]);
 const target=nativePoint([east+Math.sin(a)*Math.cos(t)*d,eyeHeight+Math.sin(t)*d,north+Math.cos(a)*Math.cos(t)*d]);
 return [...eye,...target,2*Math.atan(Math.tan(hFov*Math.PI/360)/aspect)];
}
function mirrorTriples(source:Float32Array):Float32Array {
 const out=source.slice();for(let i=2;i<out.length;i+=3)out[i]=-out[i]!;return out;
}
export function nativeMesh(mesh:GalleryMesh):GalleryMesh {
 const indices=mesh.indices.slice();
 for(let i=0;i<indices.length;i+=3){const q=indices[i+1]!;indices[i+1]=indices[i+2]!;indices[i+2]=q;}
 return {...mesh,positions:mirrorTriples(mesh.positions),...(mesh.normals?{normals:mirrorTriples(mesh.normals)}:{}),indices};
}
/** Centered, hand-authored single-prop sample cards are not survey-space scenes and must not be reflected.
 * Individual archived house and surface cards derive from survey space, so use the same conversion. */
export function nativeModel(model:GalleryModel):GalleryModel {return {...model,meshes:model.meshes.map(nativeMesh)};}
export function obliqueCamera(board:GalleryMesh):StageCamera {
 let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
 for(let i=0;i<board.positions.length;i+=3){const x=board.positions[i]!,z=board.positions[i+2]!;
  xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);}
 const x=(xmin+xmax)/2,z=(zmin+zmax)/2,span=Math.max(55,xmax-xmin,zmax-zmin);
 return [...nativePoint([x-span*.66,span*.81,z-span*.87]),...nativePoint([x,3,z]),.81];
}
