import type {Survey,XYZ} from "../../../../../construction/observed-model";
import data from "./generated.json";

type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=data.cells;
export const krasavinskayaNorthParcelGroups=data.groups;
export const krasavinskayaNorthParcelPathBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaNorthParcelEvidence={
 contactsM:data.contactsM,archiveSeamM:data.archiveSeamM,pathMeters:data.pathMeters,routeM2:data.routeM2,
};
const up:XYZ=[0,1,0];
const p=(a:number[]):XYZ=>[a[0]!/1000,.032,a[1]!/1000];

/** Source centerlines only. The physical stubs are authored once in the
 * 96 m mesh cells, with no facade access or path across an unrecorded gap. */
export function drawKrasavinskayaNorthParcelPaths(d:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
  for(const [id,faces] of Object.entries(part))for(const a of faces){
   d.tri("kondratovo.krasavinskaya.northParcels.path."+id,"signedNorthParcelFootway","vergeDirtTread",p(a[0]!),p(a[1]!),p(a[2]!),up);
   count++;
  }
 }
 return count;
}
