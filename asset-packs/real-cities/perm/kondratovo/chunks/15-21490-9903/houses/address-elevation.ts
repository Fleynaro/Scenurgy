import type { Ink, LOD } from "../../../../../construction/observed-model";

/** An address can replace only the rows actually visible from its street surveys.
 * u is metres along the current real edge; depth is distance outward in metres. Renderer
 * callbacks preserve shared-volume clipping and centre-vs-world placement. */
export type ElevationRectangle=(id:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,depth:number)=>void;
export type ElevationBox=(id:string,kind:string,ink:Ink,u:number,y:number,offset:number,w:number,h:number,depth:number)=>void;
export interface AddressElevation {
  partId:string;ring:number;edge:number;face:string;
  originX:number;tangentX:number;length:number;height:number;lod:LOD;
  rect:ElevationRectangle;box:ElevationBox;
}
export type AddressElevationReader=(e:AddressElevation)=>{windows:number;replacesLevel:(storey:number)=>boolean}|undefined;
