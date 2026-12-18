import { parseSymbol } from "@scenurgy/contracts";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { observedCard, Survey, type LOD, type Ink, type XYZ, type XZ } from "../../../../../construction/observed-model";
import { nativeModel } from "../../../native-frame";
import { sourcePoint } from "../../../coords";
import records from "./source.json";
import {drawNorthwestSportFrontage} from "./frontage";
export type SportId = keyof typeof records.rings;
type Quad = readonly [XZ,XZ,XZ,XZ];
/** Native archive order is SE, SW, NW, NE for each of these three bounded
 * public surfaces. This is the actual ellipsoidal source, not a crop of a photo. */
export function groundRing(id:SportId):Quad {
 return records.rings[id].map(p=>sourcePoint(9902,p[0]!,p[1]!,21490,15)) as unknown as Quad;
}
export {records as northwestSportgroundEvidence};
export const sportgroundCell="x-2-z1";
const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const round=(s:Survey,id:string,k:string,ink:Ink,a:XYZ,b:XYZ,r:number)=>s.rod(id,k,ink,a,b,r,r,s.lod==="near"?7:s.lod==="mid"?5:4);
const symbol=(s:string)=>parseSymbol("real-cities:"+s,"/real-cities");
function pad(s:Survey,id:SportId,ink:Ink){const q=groundRing(id);s.quad("nw.sports."+id+".sourceGround","surveyedPlaySurface",ink,at(q[0],.086),at(q[1],.086),at(q[2],.086),at(q[3],.086),[0,1,0]);}
/** Polygon remains mathematically unchanged. Only a separate, short northern apron
 * is inferred: from the public street multiple machines and the edge of the grey
 * pavement can be seen north of the archived exercise polygon. */
function apron(s:Survey){const r=groundRing("477260");s.quad("nw.sports.477260.streetApron","observedApproximatePaving","stone",at(r[2],.086),at(r[3],.086),[-142.08,.086,163.55],[-152.05,.086,162.20],[0,1,0]);}
/** One frame per visible span, open between the metal supports (never an opaque
 * billboard). Thin strands are folded into each material bucket, and vanish by LOD. */
function ballstop(s:Survey,owner:SportId,a:XZ,b:XZ,edge:string,h:number){const id="nw.sports."+owner+"."+edge,dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz),n=Math.max(1,Math.round(d/3.05));
 const y=.09,ta:XZ=[dx/d,dz/d],out:XYZ=[-ta[1],0,ta[0]];
 for(let i=0;i<=n;i++){const p=blend(a,b,i/n);round(s,id+".post"+i,"ballStopUpright","darkBlue",at(p,y),at(p,h),.045);}
 round(s,id+".head","ballStopTopRail","darkBlue",at(a,h),at(b,h),s.lod==="far"?.035:.028);
 if(s.lod==="far")return;
 // Wider than physical wire but open and well below a pixel away from the street.
 // Draw both sides by explicit winding so it stays visible from either public road.
 const strand=(id:string,a:XYZ,b:XYZ,c:XYZ,d:XYZ)=>{s.quad(id,"ballStopMesh","door",a,b,c,d,out);s.quad(id,"ballStopMesh","door",d,c,b,a,[-out[0],0,-out[2]]);};
 const st=s.lod==="near"?.36:.67,half=s.lod==="near"?.009:.011;
 for(let j=st;j<d-.1;j+=st){const p=blend(a,b,(j-half)/d),q=blend(a,b,(j+half)/d);strand(id+".meshV",at(p,.21),at(q,.21),at(q,h),at(p,h));}
 for(let z=.36;z<h-.18;z+=st){strand(id+".meshH",at(a,z-half),at(b,z-half),at(b,z+half),at(a,z+half));}
}
/** Only the near northern hoop was resolved, with an approximate base in the
 * north public view. The deep side has no invented second hoop or markings. */
function basketball(s:Survey){pad(s,"477258","russet");const q=groundRing("477258");ballstop(s,"477258",q[1],q[2],"westNet",4.35);ballstop(s,"477258",q[2],q[3],"northNet",4.35);
 const id="nw.sports.477258",x=-135.45,z=163.23;
 round(s,id+".basketStanchion","basketSupport","blue",[x,.086,z],[x,2.50,z],.086);
 round(s,id+".basketArm","basketSupport","blue",[x,2.50,z],[x,3.37,z-.97],.077);
 round(s,id+".shortNeck","basketSupport","blue",[x,3.37,z-.97],[x,3.46,z-1.42],.060);
 s.box(id+".basketBack","basketBackboard","shutterBuff",[x,3.46,z-1.49],[1,0],[0,1],1.53,.91,.08);
 if(s.lod==="far")return;
 const y=3.12,cz=z-1.78,r=.225,N=s.lod==="near"?14:8;
 for(let i=0;i<N;i++){const a=i/N*2*Math.PI,b=(i+1)/N*2*Math.PI;
  round(s,id+".ring","basketRing","terra",[x+r*Math.cos(a),y,cz+r*Math.sin(a)],[x+r*Math.cos(b),y,cz+r*Math.sin(b)],.011);}
 if(s.lod==="near"){round(s,id+".brace","basketBrace","blue",[x,.16,z+.66],[x,2.02,z],.027);
  for(const [a,b] of [[[x-.27,3.16],[x-.27,3.52]],[[x+.27,3.16],[x+.27,3.52]],[[x-.27,3.52],[x+.27,3.52]]] as const)
   round(s,id+".rimGuide","basketTarget","white",[a[0],a[1],z-1.542],[b[0],b[1],z-1.542],.012);}
}
/** Distinct blue steel outdoor fitness stations visible in two public approaches.
 * Bare local anchors are deliberately approximate (one perspective's ground ray);
 * programme/brand/count for the unseen rear of the pad is not asserted. */
function exercise(s:Survey){pad(s,"477260","stone");apron(s);
 const fixtures=records.exerciseStations;
 for(let i=0;i<fixtures.length;i++){const f=fixtures[i]!,x=f.x,z=f.z,id="nw.sports.477260.exercise"+i,top=f.kind==="highBars"?1.80:f.kind==="twinUpright"?1.42:1.04;
  const R=(part:string,a:XYZ,b:XYZ,r:number,ink:Ink="zinc")=>round(s,id+"."+part,"publicFitnessEquipment",ink,a,b,r);
  const post=(part:string,dx:number,dz:number,h:number)=>{R(part,[x+dx,.087,z+dz],[x+dx,h,z+dz],.069,"blue");
   if(s.lod==="near")s.box(id+"."+part+"Foot","fitnessBasePlate","darkBlue",[x+dx,.111,z+dz],[1,0],[0,1],.27,.048,.23);};
  if(f.kind==="highBars"||f.kind==="twinUpright"){post("uprightA",-.30,0,top);post("uprightB",.30,0,top);
   R("crossbar",[x-.30,top,z],[x+.30,top,z],.033);
   if(s.lod!=="far" && f.kind==="twinUpright"){for(const d of [-.30,.30])R("return"+(d>0?"R":"L"),[x+d,top-.10,z],[x+d,top-.10,z+.32],.024);}
  }else if(f.kind==="steppers"){post("centre",0,0,top);
   if(s.lod!=="far")for(const sign of [-1,1]){R("lever"+(sign>0?"R":"L"),[x,.74,z],[x+sign*.45,.37,z+.21],.032);s.box(id+".footplate"+(sign>0?"R":"L"),"exerciserFootplate","blue",[x+sign*.45,.36,z+.22],[1,0],[0,1],.21,.06,.37);}
   R("bar",[x-.38,top,z],[x+.38,top,z],.027);
  }else{post("base",0,0,.60);for(const d of [-.22,.22]){R("lower"+(d>0?"R":"L"),[x,.53,z],[x+d,.70,z],.034);R("handle"+(d>0?"R":"L"),[x+d,.70,z],[x+d,1.19,z],.030);}}
 }
}
function eastern(s:Survey){pad(s,"464340","russet");const q=groundRing("464340");ballstop(s,"464340",q[2],q[3],"northNet",4.10);ballstop(s,"464340",q[3],q[0],"distantEastNet",4.10);}
export const northwestSportgroundDraw = { "477258":basketball,"477260":exercise,"464340":eastern } as const;
function materials(m:GalleryMesh):GalleryMesh{if(m.material==="real-cities:russet")return {...m,material:"real-cities:northwestOutdoorCourtRubber",stock:"asphalt",stockStrength:.19,color:[.585,.413,.393],roughness:.955,metallic:0,
 ...(m.surfaces?{surfaces:m.surfaces.map(r=>({...r,substance:symbol("rubber")}))}:{})};if(m.material==="real-cities:stone")return {...m,material:"real-cities:northwestExerciseBed",stock:"concrete",stockStrength:.24,color:[.612,.592,.551],roughness:.91};return m;}
/** Unmirrored, world ENU space just like the other conditional surface layers in
 * the stream provider. Only one owner game cell may draw these three asset polygons. */
export function buildNorthwestSportgrounds(lod:LOD,cell=sportgroundCell):GalleryModel{
 if(cell!==sportgroundCell)return {meshes:[],facts:{archivedSportsSurfaces:0}};
 const s=new Survey(lod);for(const draw of Object.values(northwestSportgroundDraw))draw(s);drawNorthwestSportFrontage(s,cell);
 return {meshes:s.model().meshes.map(materials),facts:{archivedSportsSurfaces:3,visibleExerciseClusters:records.exerciseStations.length}};
}

/** Individual gallery builders reuse their own source-bound geometry in a centred native
 * frame. They are for inspection; only buildNorthwestSportgrounds places the grounds. */
export function northwestSportgroundCard(id:SportId){
 const label={"477258":"Баскетбольная площадка","477260":"Уличные тренажёры","464340":"Восточная спортивная площадка"}[id];
 return observedCard("perm-kondratovo-sportground-"+id,label,"Пермь / Кондратово / Спортивные площадки",
 "Исходный контур 1:1, оборудование по уличным панорамам у спорткомплекса «Красава».",lod=>{
  const q=groundRing(id),cx=q.reduce((n,p)=>n+p[0],0)/4,cz=q.reduce((n,p)=>n+p[1],0)/4,s=new Survey(lod);northwestSportgroundDraw[id](s);
  const local=s.model().meshes.map(materials).map(m=>({...m,positions:m.positions.map((p,i)=>i%3===0?p-cx:i%3===2?p-cz:p)}));
  return nativeModel({meshes:local,facts:{sourceSportground:id,worldCentreEastM:cx,worldCentreNorthM:cz,photoStations:records.stations.length}});
 });
}
