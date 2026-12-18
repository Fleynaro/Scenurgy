import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Existing pedestrian axis across the Krasavinskaya approach. 13257965 is
 * authored from one signed 8.127 m source segment. Frames prove zebra paint;
 * other photographed approaches are not implicitly marked as public routes. */
export const mulyankaCrossingEvidence={
 tile:"15/21492/9900",row:224,id:"13257965",west:[1083.1781977544,1334.6396333124] as XZ,
 east:[1088.2568301563,1328.2948767138] as XZ,signedPath:"10008861",signedRoad:"20345640",
 stations:["1408518859_648862868_23_1758789925","1408517314_648864183_23_1758789922"] as const,
};
const cell="x11-z13",W=mulyankaCrossingEvidence.west,E=mulyankaCrossingEvidence.east;
const len=Math.hypot(E[0]-W[0],E[1]-W[1]),tx=(E[0]-W[0])/len,tz=(E[1]-W[1])/len;
const stripeCount=7,w=1.36;
const project=(along:number,side:number):XZ=>[W[0]+tx*along-tz*side,W[1]+tz*along+tx*side];
const corners=[project(0,-w),project(0,w),project(len,-w),project(len,w)];
export const mulyankaCrossingCellBounds={[cell]:[
 Math.min(...corners.map(p=>p[0])),Math.min(...corners.map(p=>p[1])),
 Math.max(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[1])),
] as const};

export function drawNortheastMulyankaCrossing(d:Survey,id?:string):number{
 if(id!==undefined&&id!==cell)return 0;
 const ends=(s:number,side:number):XYZ=>{const [e,n]=project(s,side);return [e,.039,n];};
 // Worn white paint on the original crossing. Do not construct a fictitious
 // asphalt island, cross-traffic routing, or widen the original road.
 for(let i=0;i<stripeCount;i++){
   // Projection against the archived road mesh at both outer corners leaves
   // an unpainted western approach. Do not put pigment on the lawn.
   const j=2.23+i*.83, trim=.015*(i%3);
   const p=ends(j,-w+trim),q=ends(j,w),r=ends(j+.43,w-trim),s=ends(j+.43,-w);
   d.quad("kondratovo.mulyanka.crossing.13257965."+i,"observedZebra",i===1||i===6?"roadPaintHistoricWhite":"roadPaintFadedWhite",p,q,r,s,[0,1,0]);
 }
 return stripeCount;
}
