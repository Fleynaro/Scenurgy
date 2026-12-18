import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
import data from "./banks.generated.json";
import file from "./evidence.json";

export const sadovoeBankCells:ReadonlySet<string>=new Set(Object.keys(data.cells));
export const sadovoeBankEvidence=file;
const id="sadovoe.reviewedBank371.";
const nativeCell=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const [a,b]=file.archiveRoad as [number[],number[]];
const gradient=(b[1]!-a[1]!)/(b[0]!-a[0]!);
const df=Math.hypot(1,gradient);
const base=(e:number)=>a[1]!+(e-a[0]!)*gradient;
const mix=(a:number,b:number,q:number)=>a+(b-a)*Math.min(1,Math.max(0,q));
const north=(e:number)=>base(e)+mix(3.255,3.25*df,(e-423.10)/(file.north.to-423.10));
const south=(e:number)=>mix(base(e)-3.249,base(e)+(file.south.contact[1]!-base(file.south.to)),(e-file.south.returnFrom)/(file.south.to-file.south.returnFrom));
const rail=data.rail.map(([e,n]):XZ=>[e!/1000,n!/1000]);

/** Planar native curb pieces cross the cell boundary exactly. The easting
 * plane is split at X=384 and the road edge itself at Z=-384, so no geometry
 * can be lost when an adjacent clipped payload arrives independently. */
function curbPieces(key:"north"|"south"){
  const row=file[key],z=key==="north"?north:south,from=row.from,to=row.to;
  const ctl=key==="north"?[423.10]:[file.south.returnFrom];
  const cuts=[from,384,...ctl,to].sort((a,b)=>a-b);
  if(z(from)>-384&&z(to)<-384){
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1]!,b=cuts[i]!,na=z(a),nb=z(b);
      if(na>-384&&nb<-384){cuts.push(a+(b-a)*(na+384)/(na-nb));break;}
    }
    cuts.sort((a,b)=>a-b);
  }
  return cuts.slice(1).map((b,i)=>{
    const a=cuts[i]!,e=(a+b)*.5;return {a,b,z,home:nativeCell(e,z(e)),i};
  });
}
function curb(d:Survey,key:"north"|"south",s:ReturnType<typeof curbPieces>[number]){
  const finish=file[key].to,top=(e:number)=>mix(.108,.143,(e-(finish-2.95))/2.95);
  const low=(e:number)=>mix(.025,-.002,(e-(finish-2.95))/2.95);
  const width=(e:number)=>mix(.136,.123,(e-(finish-2.95))/2.95);
  // Section ends match the two separate observed families. Define side
  // vertices against the same E plane, rather than mitering each chunk.
  const at=(e:number,side:number,y:number):XYZ=>[e,y,s.z(e)+side*width(e)*df*.5];
  const k=id+"curb."+key+"."+s.i,a=s.a,b=s.b;
  const zside=(i:number)=>d.quad(k+".face."+i,"publicCurb","sill",at(a,i,low(a)),at(b,i,low(b)),
    at(b,i,top(b)),at(a,i,top(a)),[0,0,i]);
  d.quad(k+".top","publicCurb","sill",at(a,-1,top(a)),at(b,-1,top(b)),at(b,1,top(b)),at(a,1,top(a)),[0,1,0]);
  zside(-1);zside(1);
  // The posts nearest to the road use one recurring stone pitch. The global
  // phase is not restarted at each cell border. At Mid/Far no welded seam.
  if(d.lod==="near")for(let e=file[key].from+.78;e<b-.012;e+=.78){
    if(e<=a+.012)continue;
    const west=e-.005,east=e+.005;
    d.quad(k+".joint."+Math.round(e*100),"curbJoint","seamConcrete",at(west,-.88,top(e)+.001),at(east,-.88,top(e)+.001),
      at(east,.88,top(e)+.001),at(west,.88,top(e)+.001),[0,1,0]);
  }
  return Math.hypot(b-a,s.z(b)-s.z(a));
}
function fence(d:Survey,i:number,a:XZ,b:XZ){
 const sides=d.lod==="near"?5:d.lod==="mid"?4:3,k=id+"guard.panel."+i,p=(v:number,y:number):XYZ=>[mix(a[0],b[0],v),y,mix(a[1],b[1],v)];
 d.rod(k+".upper","publicFenceRail","zinc",p(0,.804),p(1,.804),.023,.023,sides);
 d.rod(k+".lower","publicFenceRail","zinc",p(0,.212),p(1,.212),.016,.016,sides);
 const diamond=[p(.076,.511),p(.48,.786),p(.925,.511),p(.49,.230)] as const;
 for(let j=0;j<4;j++)d.rod(k+".diamond."+j,"publicFenceDiamond","zinc",diamond[j]!,diamond[(j+1)%4]!,d.lod==="far"?.011:.014,d.lod==="far"?.011:.014,sides);
 if(d.lod==="near"){
   d.rod(k+".weld1","publicFenceBrace","zinc",p(0,.214),diamond[0],.012,.012,sides);
   d.rod(k+".weld2","publicFenceBrace","zinc",p(1,.802),diamond[2],.012,.012,sides);
 }
}
type Key=keyof typeof data.cells;

/** Reconnect the missing banks of the same original road. No new lane,
 * pedestrian crossing, speed bump, prop, or access point is added. */
export function drawSadovoeBankSeam(d:Survey,tiles:readonly AreaTile[],cell?:string){
 let turfM2=0,asphaltM2=0,curbM=0,panels=0,posts=0;
 const stats=()=>({sadovoeBankTurfM2:turfM2,sadovoeBankAsphaltM2:asphaltM2,sadovoeBankCurbM:curbM,sadovoeBankPanels:panels,sadovoeBankPosts:posts});
 if(cell&&!sadovoeBankCells.has(cell))return stats();
 const tile=tiles.find(t=>t.available&&t.key===file.tile);
 if(!tile)return stats();
 const has=(id:string,kind:string)=>tile.streets.some(f=>f.id===id&&f.kind===kind);
 // The south edge enters x3-z-5 well before the road centreline does.
 // This South-only clip intentionally has the adjoining lawn and walk
 // but no standalone road axis; they are its two local support records.
 const shoulderOnly=cell==="x3-z-5"&&has(file.southGreen,"green")&&has("17840231","walk");
 if(!has(file.road,"road")&&!shoulderOnly)return stats();
 const keys=cell?[cell as Key]:Object.keys(data.cells) as Key[];
 for(const k of keys)for(const kind of ["turf","pave"] as const){
  const patch=data.cells[k][kind];
  const at=([e,n]:readonly number[]):XYZ=>[e!/1000,kind==="turf"?.004:.025,n!/1000];
  for(const [a,b,c] of patch.triangles)d.tri(id+k+"."+kind,kind==="turf"?"roadsideGrass":"roadMargin",
    kind==="turf"?"roadsideTurf":"roadWingTarmac",at(a!),at(b!),at(c!),[0,1,0]);
  if(kind==="turf")turfM2+=patch.areaM2;else asphaltM2+=patch.areaM2;
 }
 for(const v of ["north","south"] as const)for(const piece of curbPieces(v))if(!cell||cell===piece.home)curbM+=curb(d,v,piece);
 // rail[0] is the original last post, already emitted by drawSadovoeOutbound.
 if(tile.streets.some(f=>f.id===file.northGreen&&f.kind==="green"))for(let i=1;i<rail.length;i++){
   const a=rail[i-1]!,b=rail[i]!;
   if(!cell||cell===nativeCell((a[0]+b[0])*.5,(a[1]+b[1])*.5)){fence(d,i,a,b);panels++;}
   if(!cell||cell===nativeCell(b[0],b[1])){
     d.rod(id+"guard.post."+i,"publicFencePost","zinc",[b[0],.004,b[1]],[b[0],.868,b[1]],.038,.036,d.lod==="near"?5:d.lod==="mid"?4:3);posts++;
   }
 }
 return stats();
}
