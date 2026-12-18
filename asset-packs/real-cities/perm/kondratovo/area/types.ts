/** Geographic-owner records in global ENU centimetres, rounded only after clipping.
 * World streaming origins, draw order and settings never change a source identity. */
export type CM=readonly [number,number];
export interface Shape {rings:readonly (readonly CM[])[];roof:readonly number[];extra?:readonly CM[];}
export interface ArchivePart {id:string;h:number|null;polys:readonly Shape[];}
export interface ArchiveBuilding {id:string;refs:readonly string[];parts:readonly ArchivePart[];}
export interface AreaFeature {id:string;kind:"road"|"walk"|"green"|"crossing"|"parking";cls:string;ref:number;lines?:readonly (readonly CM[])[];polys?:readonly Shape[];}
export interface AreaTile {key:string;available:boolean;sourceCount:number;buildings:readonly ArchiveBuilding[];streets:readonly AreaFeature[];}
