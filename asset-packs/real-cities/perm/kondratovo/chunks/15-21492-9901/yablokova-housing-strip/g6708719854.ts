
import {observedCard,Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import {baseFacadeStyle,paintBaseFacade} from "../../../construction/base-facade";
import type {HomeSource,Bounds} from "./survey-home";
import receipt from "./g6708719854.source.json";

const source:HomeSource=receipt.source, entrances=receipt.door;
const id="kondratovo."+source.id;
const pts=source.parts.flatMap(p=>p.fragments.flatMap(f=>f.polygons.flatMap(g=>g.ring)));
const by=(j:number)=>pts.map(p=>p[j]!);
const bounds:Bounds=[Math.min(...by(0))-.0001,Math.min(...by(1))-.0001,Math.max(...by(0))+.0001,Math.max(...by(1))+.0001];
const C:XZ=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2];
const owner=`x${Math.floor(C[0]/96)}-z${Math.floor(C[1]/96)}`;
const stations=[[853.91353,511.38090],[822.86978,528.89070]] as const;
const matches=new Map<string,number[]>();
// Only join an original entrance coordinate to the source face it actually lies on;
// never transfer it from one signed part to another by a visual guess.
for(const e of entrances){
 const hits:{key:string;t:number;miss:number}[]=[];
 for(const [j,p] of source.parts.entries())for(const [f,q] of p.fragments.entries())
  for(const [i,r] of q.physicalWallRuns.entries())for(let v=1;v<r.length;v++){
   const a=r[v-1]!,b=r[v]!,L=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!),dx=(b[0]!-a[0]!)/L,dz=(b[1]!-a[1]!)/L;
   const ex=e.p[0]!-a[0]!,ez=e.p[1]!-a[1]!,t=ex*dx+ez*dz,miss=Math.abs(ex*dz-ez*dx);
   if(miss<.15&&t>.68&&t<L-.68)hits.push({key:[j,f,i,v].join("."),t,miss});
  }
 hits.sort((a,b)=>a.miss-b.miss);
 const k=hits[0];if(k){const a=matches.get(k.key)??[];a.push(k.t);matches.set(k.key,a);}
}
function draw(d:Survey,local=false,detail=true){
 let doors=0,panels=0;
 const pos=(q:readonly number[],Y:number):XYZ=>[q[0]!-(local?C[0]:0),Y,q[1]!-(local?C[1]:0)];
 for(const [j,p] of source.parts.entries())for(const [f,g] of p.fragments.entries()){
  const H=p.heightM,tag=id+".part."+j+"."+f;
  if(H==null)continue;
  for(const [gI,q] of g.polygons.entries())for(const [a,b,c] of q.top)
   d.tri(tag+".roof."+gI,"sourceRoof","roof",pos(q.ring[a!]!,H),pos(q.ring[b!]!,H),pos(q.ring[c!]!,H),[0,1,0]);
  for(const [i,r] of g.physicalWallRuns.entries())for(let v=1;v<r.length;v++){
   const a=r[v-1]!,b=r[v]!,L=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);
   if(L<.001)continue;
   const U:XZ=[(b[0]!-a[0]!)/L,(b[1]!-a[1]!)/L],N:XZ=[-U[1],U[0]], n:XYZ=[N[0],0,N[1]];
   const origin=pos(a,0),end=pos(b,H),key=tag+".wall."+i+"."+v;
   const basis=stations.some(q=>((q[0]-a[0]!)*N[0]+(q[1]-a[1]!)*N[1])>6);
   // Photo-confirmed dark urban cladding; the southeast warm wings are not copied to the hidden rear.
   const warm=j===1, color:Ink=!basis?"baseGray":warm?"shopWalnut":"shopCharcoal";
   const known=matches.get([j,f,i,v].join("."));
   if(!detail){
    d.quad(key,"sourceWall","baseGray",origin,pos(b,0),end,pos(a,H),n);
    continue;
   }
   if(L<2.8||d.lod==="far"||!basis){
    const c=paintBaseFacade(d,{id:key,a:[origin[0],origin[2]],b:[end[0],end[2]],outward:N,top:H,blank:L<1.6,entriesAt:known??[]},
     baseFacadeStyle(source.id,H,undefined,"urban-residential",{wall:color,accent:"baseGray",glass:"glass3",floors:16,accentPattern:"none"}));
    doors+=c.schematicEntrances;continue;
   }
   const at=(x:number,y:number,d=0):XYZ=>[origin[0]+x*U[0]-d*N[0],y,origin[2]+x*U[1]-d*N[1]];
   const rect=(id:string,ink:Ink,a:number,b:number,c:number,e:number,depth=0)=>{
    if(b-a<1e-6||e-c<1e-6)return;
    d.quad(key+"."+id,id,ink,at(a,c,depth),at(b,c,depth),at(b,e,depth),at(a,e,depth),n);
   };
   const lower=paintBaseFacade(d,{id:key+".base",a:[origin[0],origin[2]],b:[end[0],end[2]],outward:N,top:3.2,entriesAt:known??[]},{
    ...baseFacadeStyle(source.id,3.2,undefined,"urban-commercial"),wall:"shopCharcoal",glass:"smokeGlass",floors:1,accentPattern:"none"});
   doors+=lower.schematicEntrances;
   const nm=Math.max(1,Math.round(L/2.95)),dx=L/nm,dy=(H-3.45)/15;
   for(let floor=0;floor<15;floor++){
    const y=3.2+floor*dy,Y=y+dy,base=y+.37,head=Y-.34;
    for(let i=0;i<nm;i++){
     const x=i*dx,X=(i+1)*dx,trim=i%4===0?.37:.17,start=x+trim,finish=X-.12;
     rect("verticalCladdingPiers",warm?"warmBrick":color,x,start,y,Y);
     rect("unitEdge",i%4===0?"zinc":color,finish,X,y,Y);
     rect("panelSill",color,start,finish,y,base);
     rect("panelHead",color,start,finish,head,Y);
     rect("verticalGlazing",(floor*11+i*7+j*3+v)%13<2?"glass3":"glass",start,finish,base,head,.025);
     const mid=(start+finish)/2;
     if(d.lod==="near")rect("slimMullion","zinc",mid-.024,mid+.024,base,head,.015);
     panels++;
    }
   }
   rect("roofMetalTrim",color,0,L,H-.25,H);
  }
 }
 return {sourceGroup:source.id,sourceParts:source.parts.length,archiveEntranceAnchors:source.archiveEntranceCount,modeledEntrances:doors,
  maxM:48,owner,panelGlazing:panels,evidence:"east street panoramas; no closed-site route"};
}
const card=observedCard("perm-kondratovo-sadovyi-4a","Пермь / Кондратово / жилой корпус №4А","Пермь / Кондратово / Яблокова",
 "Исходные оболочки MapToGame. Облицовка и вертикальное остекление с открытых ракурсов.",lod=>{const s=new Survey(lod);return s.model(draw(s,true));});
export const g6708719854={source,cell:owner,bounds,card,place:(s:Survey,cell?:string,detail=false)=>cell!==undefined&&cell!==owner?undefined:draw(s,false,detail),
 placeBase:(s:Survey,cell?:string)=>cell!==undefined&&cell!==owner?undefined:draw(s,false,true)};
