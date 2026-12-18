import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import data from "./ground.generated.json";
type Box=readonly [number,number,number,number];
type Pt=readonly [number,number];
type Patch={top:readonly (readonly [Pt,Pt,Pt])[];sides:readonly (readonly [Pt,Pt])[]};
const cells=data.cells as unknown as Readonly<Record<string,Readonly<Record<string,Patch>>>>;
/** Authoring evidence ties signed thin parcel boundaries and lawns to local ground-level views. */
export const shosseynayaStroiteleyVergeEvidence=data;
/** Compact ENU bounds retain the owning street and its horizontal object reach. */
export const shosseynayaStroiteleyVergeBounds=data.bounds as unknown as Readonly<Record<string,Box>>;
const faceHeight:Readonly<Record<string,number>>={"217":1.58,"218":1.68,"220":1.70,"226":1.62};
/** Compare broad powdered metal panels and utility posts from actual street images.
 * @param d destination metric Survey; @param cell omitted for the complete two sites.
 * @returns Number of independently rendered fence sides, shrub/lawn tops and pole fixtures. */
export function drawShosseynayaStroiteleyVerges(d:Survey,cell?:string,overview=false){
 let sides=0,tops=0,poles=0,lamps=0;
 const v=(p:Pt,y:number):XYZ=>[p[0],y,p[1]];
 const key="kondratovo.shosseynaya.stroiteley.observed";
 for(const [id,p] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [name,part] of Object.entries(p)){
   const lawn=name==="lawn",tag=lawn?"sourceLawn":"sourceSheetFence",k=key+"."+name+"."+id;
   const h=lawn?.014:faceHeight[name]!;
   const ink:Ink=lawn?"roadsideTurf":name==="220"||name==="226"?"stone":"agedBrownRibbedMetal";
   for(const [a,b,c] of part.top){d.tri(k,tag,ink,v(a,h),v(b,h),v(c,h),[0,1,0]);tops++;}
   for(const [a,b] of part.sides){
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),du=[dx/l,dz/l] as const,dn=[dz/l,-dx/l] as const;
    d.quad(k,tag,ink,v(a,.004),v(b,.004),v(b,h),v(a,h),[dn[0],0,dn[1]]);
    // Cap strips follow the actual cut boundary lines and do not bridge any gate gap.
    if(d.lod==="near"&&l>.70)d.box(k+".cap","sheetFenceTop","zinc",[(a[0]+b[0])/2,h-.014,(a[1]+b[1])/2],du,dn,l,.028,.025);
    sides++;
   }
  }
 }
 if(!overview)for(const p of data.poles){
  if(cell!==undefined&&cell!==p.cell)continue;
  const [x,z]=p.at as [number,number],[lx,lz]=p.lean as [number,number],head:XYZ=[x+lx,p.height,z+lz],k=key+"."+p.id;
  d.rod(k,"observedVergePole","seamConcrete",[x,.006,z],head,.098,.067,d.lod==="near"?8:5);poles++;
  if(p.type==="lamp"){
   const stem:XYZ=[head[0],p.height-.48,head[2]],f:XYZ=[head[0]+.43,p.height-.05,head[2]-.30];
   d.rod(k+".arm","lampArm","zinc",stem,f,.033,.024,6);
   d.box(k+".housing","lampHousing","black",[f[0]+.07,f[1],f[2]-.03],[.82,-.572],[.572,.82],.28,.115,.16);
   d.box(k+".lens","lampOptic","curtain",[f[0]+.07,f[1]-.069,f[2]-.03],[.82,-.572],[.572,.82],.21,.028,.123);
   lamps++;
  }else if(p.id==="stroiteley-a"&&d.lod!=="far"){
   d.rod(k+".crossarm","utilityCrossarm","zinc",[head[0]-.48,head[1]-.19,head[2]],[head[0]+.48,head[1]-.19,head[2]],.036,.036,5);
  }
 }
 return {sides,tops,poles,lamps};
}
