import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
const tile="15/21490/9903",road="10663828";
export const sadovoeEastParkingCell="x-2-z-2";
const refs=["1408394066_649015811_23_1759223655","1408394317_649012802_23_1759223663"] as const;
/** Three observed parked positions south of the entrance walk and five to its north.
 * The original pavement has no individual stripes: never turn these historical side-by-side
 * observations into white markings or a statement of legal capacity. */
const poses=[
 [-158.51,-189.04],[-158.29,-186.46],[-158.18,-184.06],
 [-156.85,-171.57],[-156.75,-168.87],[-156.63,-165.27],[-156.52,-162.74],[-156.12,-160.49],
] as const;
export const sadovoeEastParkingSlots=poses.map(([x,z],i)=>({
 id:"sadovoe-east-observed-"+(i+1),tile,sourceAreaId:road,date:"2025-09-15",source:[...refs],
 position:[x,.025,z] as XYZ,yawDegrees:96,evidence:"historical-unmarked-public-frontage" as const,
 yawEvidence:"Noses face the public carriageway in both headings; no individual painted bay boundaries.",
 access:"clearance-review" as const,autoPlace:false,group:i<3?"south-of-entry-path":"north-of-entry-path",
 uncertainty:{centreM:i<3?1.15:1.55,headingDegrees:16},
 clearanceNote:i===7?"Adjacent mapped walk: historical observation only, no free envelope certified.":"Historical occupied position; a vehicle may overhang the archive road edge."
}));
const street:XZ[]=[[-157.83,-202.67],[-151.80,-166.45],[-149.89,-141.37]];
// Archived physical ribbon uses a 4.2 m cross section; choose the true outward normal.
const off=(a:XZ,b:XZ):XZ=>{const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z);return [-2.1*z/l,2.1*x/l];};
const sample=(a:XZ,b:XZ,z:number):XZ=>{const v=off(a,b);return [a[0]+v[0]+(z-a[1]-v[1])*(b[0]-a[0])/(b[1]-a[1]),z];};
const Y=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
// Interpolate only the observed west kerb; grey band is pavement, not an extra travel lane.
// The native northern walking link (14227597) terminates the study, not a row of invented bays.
const rear=(n:number):XZ=>[-159.67+(n+187.59)*.0797,n];
export function drawSadovoeEastParking(s:Survey,tiles:readonly AreaTile[],cell?:string){
 if((cell!==undefined&&cell!==sadovoeEastParkingCell)||!tiles.some(t=>t.available&&t.key===tile&&t.streets.some(v=>v.id===road&&v.kind==="road"&&v.cls==="8")))return 0;
 const a=street[0]!,b=street[1]!,c=street[2]!,d1=off(a,b),d2=off(b,c);
 const margin:XZ[]=[sample(a,b,-191.05),sample(a,b,-182.13),sample(a,b,-179.50),[b[0]+d1[0],b[1]+d1[1]],
  [b[0]+d2[0],b[1]+d2[1]],sample(b,c,-160.15)];
 for(let i=1;i<margin.length;i++){const u=margin[i-1]!,v=margin[i]!,j=rear(u[1]),k=rear(v[1]);
  // Existing crossing footpath 10070832 stays on top, and its route and vertices never change.
  s.quad("sadovoe.eastParking.apron","road","roadWingTarmac",Y(j,.023),Y(k,.023),Y(v,.023),Y(u,.023),[0,1,0]);
  if(i===2)continue; // No upright kerb across the observed/public source path to the entrance.
  const jw:XZ=[j[0]-.10,j[1]],kw:XZ=[k[0]-.10,k[1]];
  s.quad("sadovoe.eastParking.kerbTop","publicCurb","seamConcrete",Y(j,.107),Y(k,.107),Y(kw,.107),Y(jw,.107),[0,1,0]);
  if(s.lod!=="far")s.quad("sadovoe.eastParking.kerbLip","publicCurb","seamConcrete",Y(j,.024),Y(k,.024),Y(k,.107),Y(j,.107),[1,0,0]);}
 return poses.length;
}
