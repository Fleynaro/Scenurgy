import {Survey, observedCard, type Ink, type XYZ} from "../../../../../construction/observed-model";
import {nativeModel} from "../../../native-frame";
import type {ArchiveBuilding, CM, Shape} from "../../../area/types";
export type ScFinish = "structure"|"residential"|"education"|"civic";
export type ScRoof = "flat"|"mono"|"gable";
export interface ScPartSpec { readonly id:string; readonly use:ScFinish; readonly wall:Ink; readonly roof:Ink; readonly profile:ScRoof; readonly photoBaseRidgeM?:number; readonly photographedEaveRunM?:number; readonly authoredEdges?:readonly number[]; }
export interface ScDoor {readonly source:string;readonly number:string;readonly cm:CM;readonly part:string;readonly poly:number;readonly edge:number;}
export interface ScOwner {
 readonly group:ArchiveBuilding;readonly number:string;readonly parts:readonly ScPartSpec[];readonly doors:readonly ScDoor[];
 /** Review statements describe only visible features; everything else is labeled draft. */
 readonly evidence:string;readonly stationIds:readonly string[];
}
/** Longest exterior eave fixes the direction on this original footprint instead
 * of snapping an oblique building to the scene axes. Adjacent owners share no settings. */
function roofField(shape:Shape,h:number,profile:ScRoof,publicEaveRun?:number){
 let dx=1,dz=0,long=0;
 const ring=shape.rings[0]!;
 for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!,vx=b[0]-a[0],vz=b[1]-a[1],l=Math.hypot(vx,vz);if(l>long){long=l;dx=vx/l;dz=vz/l;}}
 const proj=(p:CM)=>(-dz*p[0]+dx*p[1])/100;
 const ts=ring.map(proj),lo=Math.min(...ts),hi=Math.max(...ts),mid=(lo+hi)/2,span=Math.max(hi-lo,.01);
 // Absolute map height remains the maximum, including at a roof ridge. An
 // inferred service shed has a slight runoff slope, not an invented storey.
 const drop=profile==="gable"?Math.min(1.65,h*.22,span*.24):Math.min(.26,h*.08,span*.045);
 const shoulder=publicEaveRun===undefined?undefined:Math.min(publicEaveRun,span/2);
 // A photographed raised strip can have a short steep front roof. Do not
 // interpolate that whole distance to the middle of the house: from the real
 // station the shallow version was hidden behind the eave and looked like a wall.
 const height=(p:CM)=>profile==="flat"?h:profile==="mono"?h-drop*(hi-proj(p))/span:
  shoulder===undefined?h-drop*2*Math.abs(proj(p)-mid)/span:h-drop*Math.max(0,1-Math.min(proj(p)-lo,hi-proj(p))/shoulder);
 const breaks=profile!=="gable"?[]:shoulder===undefined?[0]:[-span/2+shoulder,span/2-shoulder];
 return {value:(p:CM)=>proj(p)-mid,height,breaks};
}
function clipped(vertices:readonly CM[],value:(p:CM)=>number,sign:number):CM[]{
 const out:CM[]=[];
 for(let i=0;i<vertices.length;i++){const a=vertices[i]!,b=vertices[(i+1)%vertices.length]!,u=value(a)*sign,v=value(b)*sign;
  if(u>=0)out.push(a);if((u<0&&v>0)||(u>0&&v<0)){const t=u/(u-v);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}
 return out;
}
const point=(p:CM,h:number):XYZ=>[p[0]/100,h,p[1]/100];
function shell(s:Survey,prefix:string,shape:Shape,h:number,spec:ScPartSpec,doors:readonly ScDoor[],archive:boolean){
 const profile=archive?"flat":spec.profile,field=roofField(shape,h,profile,archive?undefined:spec.photographedEaveRunM);
 const vertices=[...shape.rings.flat(),...(shape.extra??[])];
 for(let k=0;k<shape.roof.length;k+=3){const t=shape.roof.slice(k,k+3).map(i=>vertices[i]!);
  // Cut measured roof triangles at the ridge, even on non-convex wings. Never
  // span a yard hole and never shift a footprint vertex or extend over a neighbour.
  let pieces:CM[][]=[t];
  for(const cut of field.breaks){
   const value=(p:CM)=>field.value(p)-cut;
   pieces=pieces.flatMap(piece=>{const dd=piece.map(value);return Math.min(...dd)<0&&Math.max(...dd)>0?[clipped(piece,value,1),clipped(piece,value,-1)]:[piece];});
  }
  for(const piece of pieces){
   for(let j=2;j<piece.length;j++)s.tri(prefix+".roof","draftRoof",spec.roof,point(piece[0]!,field.height(piece[0]!)),point(piece[j-1]!,field.height(piece[j-1]!)),point(piece[j]!,field.height(piece[j]!)),[0,1,0]);}}
 for(const [ri,ring] of shape.rings.entries()){
  let area=0;for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!;area+=a[0]*b[1]-a[1]*b[0];}
  const out=Math.sign(area)*(ri===0?1:-1);
  for(let i=0;i<ring.length;i++){
   const a=ring[i]!,b=ring[(i+1)%ring.length]!,dx=(b[0]-a[0])/100,dz=(b[1]-a[1])/100,l=Math.hypot(dx,dz);if(l<.005)continue;
   const ux=dx/l,uz=dz/l,nx=out*uz,nz=-out*ux,normal:XYZ=[nx,0,nz],id=prefix+".w"+ri+"e"+i;
   const at=(u:number,y:number,n=0):XYZ=>[a[0]/100+ux*u+nx*n,y,a[1]/100+uz*u+nz*n];
   const layer=(u:number,v:number,lo:number,hi:number,n:number,id2:string,kind:string,ink:Ink)=>{s.quad(id+id2,kind,ink,at(u,lo,n),at(v,lo,n),at(v,hi,n),at(u,hi,n),normal);};
   const ua=field.value(a),ub=field.value(b);
   const splits=field.breaks.map(cut=>(cut-ua)/(ub-ua)).filter(t=>t>0&&t<1).sort((a,b)=>a-b);
   const sequence:CM[]=[a,...splits.map((t):CM=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]),b];
   const authoredEast=!archive&&ri===0&&spec.authoredEdges?.includes(i)===true;
   if(!authoredEast||s.lod==="far")for(let m=1;m<sequence.length;m++){const p=sequence[m-1]!,q=sequence[m]!;s.quad(id,"draftExteriorWall",spec.wall,point(p,0),point(q,0),point(q,field.height(q)),point(p,field.height(p)),normal);}
   if(archive||ri!==0||s.lod==="far")continue;
   // Small unmapped utility footprints are ambiguous: don't turn every shed
   // into a dwelling or invent a garage entrance behind a neighbour's fence.
   const wallTop=Math.min(field.height(a),field.height(b));
   if(spec.photographedEaveRunM!==undefined&&nz>.7&&l>6)layer(.02,l-.02,wallTop-.12,wallTop-.018,.045,".northEave","partiallyObservedEave","umber");
   const entrances=doors.filter(x=>x.edge===i);
   if(l>1.15&&wallTop>1.5){layer(.018,l-.018,.035,Math.min(wallTop*.12,.42),.012,".base","draftPlinth","seamConcrete");}
   if(!authoredEast&&spec.use!=="structure"&&wallTop>=3&&l>=4.5){
    const count=Math.floor(l/(spec.use==="education"?3.9:3.55)),levels=Math.max(1,Math.floor(wallTop/2.95)),step=l/count;
    for(let row=0;row<levels;row++){const bot=row*(wallTop/levels)+.84,top=Math.min(wallTop-.29,bot+1.25);if(top<=bot)continue;
     for(let k=0;k<count;k++){const u=(k+.5)*step,resk=doors.some(dr=>row===0&&dr.edge===i&&Math.abs((dr.cm[0]-a[0])/100*ux+(dr.cm[1]-a[1])/100*uz-u)<1.6);if(resk)continue;
      const half=Math.min(.74,step*.23),key=".bay"+row+"x"+k;
      layer(u-half,u+half,bot,top,.021,key,"inferredWindow","smokeGlass");
      if(s.lod==="near"){layer(u-half-.035,u+half+.035,bot-.05,bot+.025,.031,key+".sill","inferredSill","sill");
       layer(u-.022,u+.022,bot,top,.025,key+".mullion","inferredMullion","frame");}
     }
    }
   }
   for(const dr of entrances){const u=(dr.cm[0]-a[0])/100*ux+(dr.cm[1]-a[1])/100*uz,half=Math.min(.47,u,l-u);if(half<.16)continue;
    layer(u-half,u+half,.01,Math.min(2.07,wallTop-.12),.03,".entry"+dr.source,"mappedResidentialEntrance","door");}
  }
 }
}
/** Individual modules each freeze only their own geometry and review record.
 * The shape is in global ENU centimetres, identical in gameplay streaming and in the parent district. */
export function southCentralDraft(config:ScOwner,extra?: (s:Survey,config:ScOwner)=>void){
 const place=(s:Survey,mode:"panorama"|"archive")=>{
  for(const part of config.group.parts){const spec=config.parts.find(x=>x.id===part.id)!;for(const [j,poly] of part.polys.entries()){
   if(part.h===null)continue; // none in this batch; never fabricate the height of an unmapped building.
   shell(s,"sc.g"+config.group.id+".p"+part.id+".s"+j,poly,mode==="panorama"?(spec.photoBaseRidgeM??part.h):part.h,spec,config.doors.filter(d=>d.part===part.id&&d.poly===j),mode==="archive");
  }}
  if(mode==="panorama")extra?.(s,config);
 };
 const card=observedCard("perm-kondratovo-sc-"+config.group.id,"Кондратово · "+(config.number?"№"+config.number:"объект "+config.group.id),"Пермь / Кондратово / 15-21490-9903 / Черновые здания",config.evidence,lod=>{
  const s=new Survey(lod);place(s,"panorama");const model=s.model({"Source group":config.group.id,"Facade evidence":config.evidence,"Mapped residential entrances":config.doors.length});
  // Standalone gallery cards should orbit their own house. World placement
  // stays exact: retain map coordinates in place() and localize this card only.
  const pts=config.group.parts.flatMap(p=>p.polys.flatMap(x=>x.rings.flat()));const x=(Math.min(...pts.map(p=>p[0]))+Math.max(...pts.map(p=>p[0])))/200,z=(Math.min(...pts.map(p=>p[1]))+Math.max(...pts.map(p=>p[1])))/200;
  return nativeModel({...model,meshes:model.meshes.map(m=>{const p=m.positions.slice();for(let i=0;i<p.length;i+=3){p[i]=p[i]!-x;p[i+2]=p[i+2]!-z;}return {...m,positions:p};})});
 });
 return {place,card,config};
}
