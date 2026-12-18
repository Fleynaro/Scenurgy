import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./south-frontage.generated.json";

type Box=readonly [number,number,number,number];
const skins={
 turf:{y:.012,ink:"roadsideTurf",kind:"surveyedStreetLawn"},
 concrete:{y:.026,ink:"panelConcrete",kind:"shortConcreteParcelApron"},
 paving:{y:.026,ink:"courtyardPaver",kind:"shortPavedParcelApron"},
 asphalt:{y:.023,ink:"roadWearDry",kind:"shortAsphaltParcelApron"},
 bed:{y:.035,ink:"roadWearDry",kind:"photographedTransverseBed"},
 paintA:{y:.039,ink:"roadPaintFadedWhite",kind:"fadedTransversePaint"},
 paintB:{y:.039,ink:"panelConcrete",kind:"abradedTransversePaint"},
} as const satisfies Record<string,{y:number;ink:Ink;kind:string}>;
type Surface=keyof typeof skins;
const surfaceKeys=Object.keys(skins) as Surface[];
interface Cell {
 readonly curb?: readonly number[][][];
 readonly fence?:readonly [XZ,XZ,string][];
 readonly shrub?:readonly number[][];
}
const cells=geometry.cells as unknown as Readonly<Record<string,Cell & Partial<Record<Surface,readonly number[][][]>>>>;
export const lowerSlobodskayaSouthSource=source,lowerSlobodskayaSouthGeometry=geometry;
const bounds:Record<string,Box>={};
for(const [id,p] of Object.entries(cells)){
 const pts=[...surfaceKeys.flatMap(k=>(p[k]??[]).flat()),...(p.curb??[]).flat(),...(p.shrub??[]),...(p.fence??[]).flatMap(([a,b])=>[a,b])];
 const xs=pts.map(r=>r[0]!),zs=pts.map(r=>r[1]!);
 bounds[id]=[Math.min(...xs)-.46,Math.min(...zs)-.46,Math.max(...xs)+.46,Math.max(...zs)+.46];
}
export const lowerSlobodskayaSouthBounds=Object.freeze(bounds);
const name="kondratovo.lowerSlobodskaya.southFrontage";
/** Low narrow ornamental conifers contrast with the hard curb;
 * the reference supports a row, not measurements of each plant. */
function conifer(s:Survey,x:number,z:number,h:number,i:number){
 const n=s.lod==="near"?8:5;
 const stem=name+".columnarEvergreen";
 s.rod(stem,"visibleEvergreenTrunk","bark",[x,.012,z],[x,h*.81,z],.05,.022,5);
 for(let j=0;j<(s.lod==="near"?4:3);j++){
  const y=h*(.12+j*.177);
  const a=(i*.27+j*1.12);
  const r=h*(.235-.043*j);
  const paint:Ink=j%3===0?"canopyCool":j%3===1?"canopyOlive":"leaf";
  s.rod(stem,"evergreenClump",paint,[x+Math.cos(a)*.10,y,z+Math.sin(a)*.087],[x,h*Math.min(1.02,.58+j*.15),z],r,.025,n);
 }
}
/** The photographic enclosure stays on the imported property boundary.
 * Widths of its pilasters, gate posts and decorative rails are estimated. */
function boundary(s:Survey,p:XZ,q:XZ,style:string){
 const key=name+".propertyBoundary";
 const dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz);
 const u:XZ=[dx/len,dz/len],n:XZ=[-u[1],u[0]];
 const at=(d:number,Y:number):XYZ=>[p[0]+u[0]*d,Y,p[1]+u[1]*d];
 const gate=style!=="brick"&&style!=="ornamental";
 const post=gate?.295:.242;
 // Each contiguous segment only owns the start pier. Gate endpoints have
 // their own lintel detail; there is no duplicate co-planar lattice.
 s.box(key+".pier","brickBoundaryPier","warmBrick",at(.065,.87),u,n,post,1.74,post);
 s.box(key+".cap","contrastingPierCap","shopWalnut",at(.065,1.755),u,n,post+.05,.047,post+.055);
 if(style==="brick"||style==="ornamental"){
  const full=style==="brick",h=full?1.39:.45;
  s.box(key+".brick","parcelPerimeterBrick","warmBrick",at(len*.5,h*.5),u,n,len,h,.176);
  s.box(key+".sill","palePerimeterCoping","sill",at(len*.5,h+.024),u,n,len,.051,.212);
  if(full)return;
 }
 const heavy=style==="woodGate"||style==="paleGate";
 const from=.11,to=len-.10;
 if(heavy){
  const ink:Ink=style==="woodGate"?"shopWalnut":"fadedZincRoof";
  s.box(key+".gateLeaf","visibleClosedPrivateGate",ink,at(len*.5,.837),u,n,len-.21,1.54,.07);
  if(s.lod==="near")for(let d=.28;d<to;d+=.22)
   s.box(key+".seam","gateSpacedSeams",style==="woodGate"?"black":"seamConcrete",at(d,.845),u,n,.016,1.46,.079);
 }else{
  const count=Math.max(2,Math.min(s.lod==="near"?30:16,Math.floor(len/(s.lod==="near"?.195:.31))));
  const min=gate?.1:.5,top=gate?1.53:1.55,h=top-min;
  for(const yy of [min+.03,top-.045])
   s.box(key+".rail",gate?"visibleClosedPrivateGate":"streetBoundaryIronwork","black",at((from+to)/2,yy),u,n,to-from,.035,.038);
  for(let i=1;i<=count;i++){
   const d=from+(to-from)*i/(count+1);
   s.box(key+".picket","verticalIronPicket","black",at(d,min+h*.5),u,n,.024,h,.0245);
  }
  if(gate&&s.lod==="near")s.box(key+".meetingStile","visibleClosedPrivateGate","black",at(len*.5,.86),u,n,.075,1.60,.064);
 }
}

export function drawLowerSlobodskayaSouth(s:Survey,cell?:string,detailed=true){
 let surfaceTriangles=0,curbSections=0,shrubs=0,fenceSections=0;
 for(const id of cell===undefined?Object.keys(cells):[cell]){
  const m=cells[id];if(!m)continue;
  for(const kind of surfaceKeys){
   const {y,ink,kind:part}=skins[kind];
   const p=(a:readonly number[]):XYZ=>[a[0]!,y,a[1]!];
   for(const [a,b,c] of m[kind]??[]){
    if(!a||!b||!c)throw Error("Invalid Slobodskaya streetfront triangle");
    s.tri(name+"."+kind+"."+id,part,ink,p(a),p(b),p(c),[0,1,0]);
    surfaceTriangles++;
   }
  }
  if(!detailed||s.lod==="far")continue;
  for(const [a,b] of m.curb??[]){
   if(!a||!b)continue;
   const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz);
   if(l<.005)continue;
   const u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]],base=.097+((curbSections*3)%7)*.003;
   const ink=curbSections%9===4?"panelConcrete":"sill";
   s.box(name+".curb."+id,"observedInterruptedWhiteCurb",ink,[(a[0]!+b[0]!)*.5,base*.5,(a[1]!+b[1]!)*.5],u,n,l,base,.152);
   curbSections++;
  }
  for(const [a,b,style] of m.fence??[]){boundary(s,a,b,style);fenceSections++}
  for(const [x,z,h] of m.shrub??[]){
   if(x===undefined||z===undefined||h===undefined)continue;
   conifer(s,x,z,h,shrubs++);
  }
 }
 return {surfaceTriangles,curbSections,shrubs,fenceSections,noNewCarriageway:true};
}
