import type {GalleryMesh,GalleryValues} from "@scenurgy/asset-sdk";
import {northeastExpansionCellBounds} from "../chunks/northeast-expansion";
import {neutralPreviewGround} from "../preview-ground";
import receipt from "../stream-data/receipt.json";
import {districtOverview} from "./overview";

export type DistrictBounds=readonly [number,number,number,number];
export const unionDistrictBounds=(a:DistrictBounds,b:DistrictBounds):DistrictBounds=>[
 Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3]),
];
const original:DistrictBounds=[receipt.sceneBox[0]!,receipt.sceneBox[1]!,receipt.sceneBox[2]!,receipt.sceneBox[3]!];
const expanded=Object.values(northeastExpansionCellBounds).reduce(unionDistrictBounds,original);

export function districtFramingBoard(includeExpansion:boolean):GalleryMesh {
 const [e0,n0,e1,n1]=includeExpansion?expanded:original;
 // Bounds are east/up/north here; the camera and rendering convert once to native coordinates.
 return neutralPreviewGround([{positions:new Float32Array([e0,0,n0,e1,0,n1])} as GalleryMesh]);
}
export function districtFramingCamera(v:GalleryValues){
 return districtOverview(districtFramingBoard(v.view==="expandedOverview"&&v.heightMode!=="archive"));
}
