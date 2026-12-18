import {sourcePoint,type PlanPoint} from "../coords";
import type {AreaFeature,AreaTile,CM} from "./types";

export type SourceSeam=readonly [previous:CM,end:CM,start:CM,following:CM];
export type SourceSeamOverride=(feature:AreaFeature,tile:string,neighbour:string,probe:SourceSeam)=>boolean;
type Endpoint={tile:string;feature:AreaFeature;edge:CM;inward:CM;key:string};
const delta=(a:PlanPoint,b:PlanPoint):PlanPoint=>[a[0]-b[0],a[1]-b[1]];
const magnitude=(p:PlanPoint)=>Math.hypot(...p);
const unit=(p:PlanPoint):PlanPoint=>[p[0]/magnitude(p),p[1]/magnitude(p)];
const dot=(a:PlanPoint,b:PlanPoint)=>a[0]*b[0]+a[1]*b[1];
const cross=(a:PlanPoint,b:PlanPoint)=>a[0]*b[1]-a[1]*b[0];
const metres=(p:CM):PlanPoint=>[p[0]/100,p[1]/100];
const lex=(a:string,b:string)=>a<b?-1:a>b?1:0;
const maximumSeamM=.065;
const split=(key:string)=>key.split("/").map(Number);
function adjacentBoundary(left:string,right:string):readonly PlanPoint[]{
 const [z,x,y]=split(left),[q,i,j]=split(right);
 if(z===undefined||x===undefined||y===undefined||i===undefined||j===undefined||z!==q||z!==15||
    ![x,y,i,j].every(Number.isInteger)||Math.abs(x-i)+Math.abs(y-j)!==1)return [];
 // Same ellipsoidal source boundary as the archive compiler, not a 96-metre game-cell edge.
 return Array.from({length:5},(_,k)=>x===i?sourcePoint(Math.max(y,j),k/4,0,x,z):sourcePoint(y,0,k/4,Math.max(x,i),z));
}
function nearBoundary(p:PlanPoint,path:readonly PlanPoint[]):boolean{
 return path.slice(1).some((b,i)=>{
  const a=path[i]!,w=delta(b,a),s=delta(p,a),u=Math.min(1,Math.max(0,dot(s,w)/dot(w,w)));
  return magnitude([s[0]-u*w[0],s[1]-u*w[1]])<=maximumSeamM;
 });
}

/** Repairs only separately clipped endpoints of the SAME active public line.
 * The archive keeps its original endpoints. Never infer bridges from nearby
 * features, do not close real gaps, and do not restore a replaced/hidden layer. */
export function sourceSeams(tiles:readonly AreaTile[],authoredSeam?:SourceSeamOverride):ReadonlyMap<AreaFeature,readonly SourceSeam[]>{
 const groups=new Map<string,Endpoint[]>();
 for(const t of tiles){
  if(!t.available)continue;
  for(const f of t.streets){
   if((f.kind!=="road"&&f.kind!=="walk")||!f.lines)continue;
   const id=JSON.stringify([f.kind,f.id,f.cls]),seen=groups.get(id)??[];
   if(!groups.has(id))groups.set(id,seen);
   for(const l of f.lines){
    if(l.length<2)continue;
    for(const [edge,inward] of [[l[0]!,l[1]!],[l.at(-1)!,l.at(-2)!]] as const){
     if(magnitude(delta(edge,inward))<3.5)continue;
     seen.push({tile:t.key,feature:f,edge,inward,key:t.key+"/"+edge.join(",")});
    }
   }
  }
 }
 const bridges=new Map<AreaFeature,SourceSeam[]>(),borders=new Map<string,readonly PlanPoint[]>();
 for(const endpoints of groups.values()){
  const pairs:{a:Endpoint;b:Endpoint;length:number}[]=[];
  for(const [i,p] of endpoints.entries())for(const q of endpoints.slice(i+1)){
   if(p.tile===q.tile)continue;
   const [a,b]=p.tile<q.tile?[p,q]:[q,p];
   const M=metres(a.edge),N=metres(b.edge),axis=delta(N,M),length=magnitude(axis);
   if(length<.015||length>maximumSeamM)continue;
   const forward=unit(axis),alongA=unit(delta(a.edge,a.inward)),alongB=unit(delta(b.inward,b.edge));
   // Endpoints must meet head-to-tail along the same continuing line. A
   // neighbouring cul-de-sac, sharp corner or parallel offset is not proof.
   if(dot(alongA,alongB)<.98||dot(alongA,forward)<.17||dot(alongB,forward)<.17)continue;
   const k=a.tile+":"+b.tile;let line=borders.get(k);
   if(!line){line=adjacentBoundary(a.tile,b.tile);borders.set(k,line);}
   if(!nearBoundary(M,line)||!nearBoundary(N,line))continue;
   pairs.push({a,b,length});
  }
  pairs.sort((x,y)=>x.length-y.length||lex(x.a.key,y.a.key)||lex(x.b.key,y.b.key)||
    x.a.feature.ref-y.a.feature.ref||x.b.feature.ref-y.b.feature.ref);
  const chosen=new Set<string>();
  for(const {a,b} of pairs){
   if(chosen.has(a.key)||chosen.has(b.key))continue;
   chosen.add(a.key);chosen.add(b.key);
   const entry:SourceSeam=[a.inward,a.edge,b.edge,b.inward];
   if(authoredSeam?.(a.feature,a.tile,b.tile,entry))continue;
   const owner=bridges.get(a.feature);
   if(owner)owner.push(entry);else bridges.set(a.feature,[entry]);
  }
 }
 return bridges;
}
function convexHull(ps:readonly PlanPoint[]):PlanPoint[]{
 const sorted=[...ps].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const side=(vertices:readonly PlanPoint[])=>{
  const v:PlanPoint[]=[];
  for(const p of vertices){
   while(v.length>1&&cross(delta(v.at(-1)!,v.at(-2)!),delta(p,v.at(-1)!))<=1e-12)v.pop();
   v.push(p);
  }
  v.pop();return v;
 };
 return [...side(sorted),...side(sorted.reverse())];
}
function clip(poly:readonly PlanPoint[],at:PlanPoint,normal:PlanPoint):PlanPoint[]{
 if(!poly.length)return [];
 const out:PlanPoint[]=[];
 for(const [i,b] of poly.entries()){
   const a=poly[(i+poly.length-1)%poly.length]!,L=dot(delta(a,at),normal),R=dot(delta(b,at),normal);
   if((L>=0)!==(R>=0)){
     const t=L/(L-R);
     out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
   }
   if(R>=0)out.push(b);
 }
 return out;
}
const cap=(p:PlanPoint,t:PlanPoint,w:number):readonly [PlanPoint,PlanPoint]=>
 [[p[0]-t[1]*w/2,p[1]+t[0]*w/2],[p[0]+t[1]*w/2,p[1]-t[0]*w/2]];

/** A 3–4 cm surface patch between the actual terminal cap edges. The two
 * clipping half-planes remove even a narrow overlap on a slightly bent line.
 * The original ribbons, water/grass polygons, selection and survey stay put. */
export function sourceSeamPatch([prev,a,b,next]:SourceSeam,width:number):readonly PlanPoint[]{
 const P=metres(a),Q=metres(b),t=unit(delta(P,metres(prev))),u=unit(delta(metres(next),Q));
 const polygon=convexHull([...cap(P,t,width),...cap(Q,u,width)]);
 return clip(clip(polygon,P,t),Q,[-u[0],-u[1]]);
}
