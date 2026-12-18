import type {Survey,XYZ,Ink} from "../../../../../../construction/observed-model";
import {crown} from "../../../../../../construction/street-plants";
import {multiStemDeciduous} from "../../../../../../construction/multi-stem-deciduous";
import {measuredFoliage,type CrownKnot} from "../../../../../../construction/foliage-envelope";
import type {AreaTile} from "../../../../area/types";
import data from "./sadovoe-west-public-link.json";

const name="sc.sadovoeWest11852634";
export const sadovoeWestPublicCells=["x1-z-4","x2-z-4"] as const;
type Cell=typeof sadovoeWestPublicCells[number];
type Ribbon={v:number[][];ix:number[]};
export const sadovoeWestPublicEvidence={
 tile:data.tile,road:data.street,drives:[data.northDrive,data.southDrive],southWalk:data.southWalk,
 lawns:data.lawns,stations:data.stations,
 note:"Both directions show the narrow lawn between the main asphalt and sidewalks. Fitted public corners and visible planting only: hidden structures, doors and access routes are not inferred.",
} as const;
const owner=(x:number,z:number)=>"x"+Math.floor(x/96)+"-z"+Math.floor(z/96);
const noise=(t:number)=>{const a=Math.sin(t*56.697+20.1)*61479.307;return a-Math.floor(a);};
function surface(s:Survey,key:string,role:string,ink:Ink,path:Ribbon,y:number){
 const at=(index:number):XYZ=>{const [e,n]=path.v[index]!;return [e!/1000,y,n!/1000];};
 for(let i=0;i<path.ix.length;i+=3)s.tri(name+"."+key,role,ink,at(path.ix[i]!),at(path.ix[i+1]!),at(path.ix[i+2]!),[0,1,0]);
}
function curb(s:Survey,cell:Cell,index:number,row:number[][]) {
 const N=row.slice(1).map((b,i)=>{
  const a=row[i]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz)||1;
  return [-dz/l,dx/l] as const;
 });
 // Use a single miter at measured turns. Shared straight endpoints use the
 // same normal when split at a gameplay boundary, avoiding a curb crack.
 const side=(j:number,k:number,h:number):XYZ=>{
  const [x,z]=row[j]!,a=N[Math.max(0,j-1)]!,b=N[Math.min(j,N.length-1)]!,mx=a[0]+b[0],mz=a[1]+b[1],l=Math.hypot(mx,mz)||1;
  const w=k/Math.max(.67,mx/l*b[0]+mz/l*b[1]);return [x!+w*mx/l,h,z!+w*mz/l];};
 for(let i=1;i<row.length;i++){
  const n=N[i-1]!,a=i-1,b=i,k=name+".curb."+cell+"."+index+"."+i,w=.062;
  s.quad(k+".cap","publicCurbCoping","panelConcrete",side(a,-w,.108),side(b,-w,.108),side(b,w,.108),side(a,w,.108),[0,1,0]);
  for(const z of [-1,1])s.quad(k+".face","publicConcreteCurb","seamConcrete",side(a,z*w,.012),side(b,z*w,.012),side(b,z*w,.108),side(a,z*w,.108),[n[0]*z,0,n[1]*z]);
 }
}
function ground(s:Survey,cell:Cell){
 const q=data.cells[cell];surface(s,"northWalk","continuingPublicFootway","footwayLinkPaving",q.northWalk,.052);
 surface(s,"roadMargins","observedRoadEdgeAsphalt","roadWingTarmac",q.roadMouth,.025);
 surface(s,"soil","unsealedOuterVerge","vergeDirtTread",q.soil,.011);
 // Real leaf piles vary by length and settle where the photo shows a grass edge.
 // The patches only touch their existing lawn or newly measured soil, not paths.
 surface(s,"autumn","observedLeafLitterEdge","vergeAutumnLeaf",q.leafEdge,.014);
 q.curbs.forEach((c,j)=>curb(s,cell,j,c));
}
function cover(s:Survey,x:number,z:number,r:number){
 const n=s.lod==="near"?20:s.lod==="mid"?12:8;
 const pt=(j:number,R:number,h=.032):XYZ=>[x+R*Math.cos(j*2*Math.PI/n),h,z+R*Math.sin(j*2*Math.PI/n)];
 for(let j=0;j<n;j++){
  const a=pt(j,r),b=pt(j+1,r),c=pt(j+1,r-.028,.034),e=pt(j,r-.028,.034);
  s.quad(name+".utilityCover.rim","observedFlushCoverRim","black",a,b,c,e,[0,1,0]);
  s.tri(name+".utilityCover","observedFlushStreetCover","roadWearDark",[x,.034,z],e,c,[0,1,0]);
 }
 if(s.lod==="near")for(const sign of [-1,1])s.box(name+".utilityCover.texture","smallCastCoverTexture","black",[x+.071*sign,.034,z],[0,1],[1,0],.30,.002,.013);
}
function birch(s:Survey,id:string,x:number,z:number,h:number,rx:number,rz:number,low:number,seed:number){
 const a=seed*.71,c=Math.cos(a),q=Math.sin(a),sides=s.lod==="near"?9:s.lod==="mid"?7:5;
 const at=(u:number,y:number,v:number):XYZ=>[x+u,y,z+v];
 const p=at(0,.006,0),m=at(c*.12,low*.80,q*.14),top=at(c*.40,h*.67,q*.37);
 s.rod(id+".base","silverStreetBirchTrunk","bark",p,at(c*.029,.75,q*.031),.14,.113,sides);
 s.rod(id+".trunk","silverStreetBirchTrunk","sill",at(c*.027,.68,q*.03),m,.114,.089,sides);
 s.rod(id+".trunk","silverStreetBirchTrunk","sill",m,top,.09,.028,sides);
 if(s.lod!=="far")for(let j=0;j<6;j++){
  const f=(j+.3)/6,d=seed+29*j,k=.78+f*(low*1.35-.78),theta=a+noise(d+3)*2*Math.PI,outer=.115-f*.029;
  // Dark, asymmetric bark markings are small shells over the pale trunk, not a second trunk.
  const taper=(k/(h*.68))*.39,pt=(u:number,y:number):XYZ=>at(c*taper+outer*Math.cos(theta+u),y,q*taper+outer*Math.sin(theta+u));
  s.quad(id+".bark"+j,"birchBarkMark","bark",pt(-.20,k-.065),pt(.43,k-.043),pt(.39,k+.032),pt(-.11,k+.041),[Math.cos(theta),0,Math.sin(theta)]);
 }
 const n=s.lod==="near"?10:s.lod==="mid"?7:5;
 for(let j=0;j<n;j++){
  const d=seed+23*j,w=a+j*2.399963,spread=.40+.27*noise(d+7),y=low+(h-low)*(.26+.52*noise(d+9)),
   u=Math.cos(w)*rx*spread+c*.36,v=Math.sin(w)*rz*spread+q*.40,from=at(c*.27,Math.min(y-.42,h*.58),q*.26),to=at(u,y,v);
  s.rod(id+".branch"+j,"birchLeadingBranch","bark",from,to,.034,.014,s.lod==="near"?6:4);
  crown(s,id+".foliage"+j,j%3===0?"canopyFadedOchre":"canopyOlive",to,rx*(.33+.13*noise(d+13)),Math.min(h-y,.88+.94*noise(d+5)),rz*(.35+.14*noise(d+1)),d);
 }
 // The final long leader has physical support from the trunk through both
 // upper crowns. A loose cap over a tall, sparse birch reads as floating debris.
 const terminal=at(c*.49,h-.33,q*.42),core=at(c*.41,h-1.42,q*.38);
 s.rod(id+".leader","longBirchLeader","bark",top,terminal,.031,.011,sides);
 crown(s,id+".upper","canopyOlive",core,rx*.53,1.16,rz*.54,seed+12);
 crown(s,id+".tip","canopyOchreLight",at(c*.50,h-.62,q*.42),rx*.39,.64,rz*.34,seed+7);
}
/** Public-only roadside assembly. The base Plan is untouched; the view follows
 * ordinary original roads and paths. No buildings, people or vehicles. */
export function drawSadovoeWestPublicLink(s:Survey,tiles:readonly AreaTile[],onlyCell?:string){
 const t=tiles.find(q=>q.key===data.tile&&q.available);if(!t?.streets.some(q=>q.id===data.street))return;
 for(const id of sadovoeWestPublicCells)if(!onlyCell||id===onlyCell)ground(s,id);
 data.trees.forEach(([x,z,h,rx,rz,low,stems,seed,kind],i)=>{
  if(onlyCell&&owner(x!,z!)!==onlyCell)return;
  const id=name+".tree"+i;if(kind===1){birch(s,id,x!,z!,h!,rx!,rz!,low!,seed!);return;}
  multiStemDeciduous(s,id,{at:[x!,z!],height:h!,spread:[rx!,rz!],crownBase:low!,stems:stems!,phase:.31*seed!,seed:seed!,
   drift:[.36*(noise(seed!)-.5),-.11+.28*(noise(seed!+3)-.5)]});
 });
 for(const [i,p] of data.wood.entries()){
  const [x,z]=p[Math.floor(p.length/2)]!;if(onlyCell&&owner(x!,z!)!==onlyCell)continue;
  const kn=p.map(k=>[k[0]!,k[1]!,k[2]!,k[3]!,k[4]!] as CrownKnot),key=name+".outerGreen"+i;
  for(const [ex,n,,h] of kn)s.rod(key+".stem","rootedStreetUndergrowth","bark",[ex,.011,n],[ex+.10,h*.62,n+.15],.067,.021);
  measuredFoliage(s,key,kn,i===0?"cool":"warm");
 }
 const [x,z,r]=data.cover;if(!onlyCell||owner(x!,z!)===onlyCell)cover(s,x!,z!,r!);
}
