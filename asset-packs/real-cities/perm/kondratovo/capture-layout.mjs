/** Offline authoring tool; no provider credentials, raw tiles, browser automation or MCP server. */
import fs from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { sourcePoint, geoPoint } from "./coords.ts";
const inputs=process.argv.slice(2).filter(v=>v!=="--reference-north");const arg=inputs[0];if(!arg)throw Error("Use --http http://127.0.0.1:4186 | --response <saved v1 tile JSON>");
const reference=process.argv.includes("--reference-north");
const tile={z:15,x:21490,y:reference?9902:9903};const tileKey=Object.values(tile).join("/");
let doc,digest;
if(arg==="--http"||arg==="--response"){
 let response;
 if(arg==="--http"){const endpoint=new URL("/v1/chunks/"+tileKey,inputs[1]||"http://127.0.0.1:4186");
  if(endpoint.protocol!=="http:"||!["127.0.0.1","localhost","[::1]"].includes(endpoint.hostname)||endpoint.username||endpoint.password)throw Error("The private map server must be local");
  const token=process.env.MAP_READ_TOKEN;if(!token)throw Error("Set MAP_READ_TOKEN for the local server");
  const res=await fetch(endpoint,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error("Map API returned "+res.status);response=await res.json();
 }else response=JSON.parse(fs.readFileSync(inputs[1],"utf8"));
 if(response.schema!=="maptogame.street-source.v1"||response.tile!==tileKey||response.frame?.id!=="perm-kondratovo-enu-v1"||
 !Array.isArray(response.features)||!(/^[a-f0-9]{64}$/).test(response.source?.vectorSha256??""))throw Error("Invalid v1 tile, frame or source digest");
 digest=response.source.vectorSha256;doc={features:response.features.map(f=>({sourceLayer:f.source.layer,id:f.source.id,sourceIndex:f.source.index,properties:f.properties,geometry:f.geometry}))};
}else throw Error("Use the curated HTTP v1 map client, or --response <captured v1 response>");
/* Crop a short piece of public right of way. A window is a publication boundary, not a feature:
 * never shift a building, straighten a road or complete a fence to fit it. North is the native tile edge. */
const round=n=>Math.round(n*1000)/1000;
const bounds=(reference?[-32,-62,32,12]:[-67,-162,47,sourcePoint(tile.y,0,0)[1]]).map(round);
const [xmin,zmin,xmax,zmax]=bounds;
const xy=p=>geoPoint(p[0],p[1]);
const same=(a,b)=>a&&b&&Math.hypot(a[0]-b[0],a[1]-b[1])<.0005;
function tidy(pts){const out=[]; for(const p of pts){const q=p.map(round);if(!same(q,out.at(-1)))out.push(q)}return out}
function trimSegment(a,b){
 let t0=0,t1=1;for(const [lo,hi,k] of [[xmin,xmax,0],[zmin,zmax,1]]) {
  const d=b[k]-a[k]; if(Math.abs(d)<1e-10){if(a[k]<lo||a[k]>hi)return;continue}
  const l=(lo-a[k])/d,h=(hi-a[k])/d;t0=Math.max(t0,Math.min(l,h));t1=Math.min(t1,Math.max(l,h));if(t1<=t0)return;
 }const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];return [at(t0),at(t1)];
}
function clipLine(line){const out=[];let chain;
 for(let i=1;i<line.length;i++){const clipped=trimSegment(line[i-1],line[i]);if(!clipped){chain=undefined;continue}
 if(!chain||!same(chain.at(-1),clipped[0])){chain=[clipped[0]];out.push(chain)}chain.push(clipped[1])}
 return out.map(tidy).filter(l=>l.length>=2);
}
function clipRing(ring){
 let p=ring.slice(); if(same(p[0],p.at(-1)))p.pop();
 for(const [k,lim,s] of [[0,xmin,1],[0,xmax,-1],[1,zmin,1],[1,zmax,-1]]){
  const next=[];for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],ina=(a[k]-lim)*s>=0,inb=(b[k]-lim)*s>=0;
   if(ina!==inb){const t=(lim-a[k])/(b[k]-a[k]);next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}if(inb)next.push(b)}
  p=next;
 } const cleaned=tidy(p);if(same(cleaned[0],cleaned.at(-1)))cleaned.pop();return cleaned;
}
const objects=[];const groupIds=new Set();
for(const [index,f] of doc.features.entries()){
 /* Labels do not carry the width or physical route classification. Only use actual surface layers. */
 const id=String(f.id??"");if(!id||!["road","vegetation"].includes(f.sourceLayer))continue;
 const g=f.geometry, cls=String(f.properties.class??f.properties.ft_type_name??"");
 const kind=f.sourceLayer==="vegetation"?"lawn":cls==="crosswalk"?"crossing":cls==="10_pedestrian"||cls==="10_park"?"walk":cls==="stairs"?"stairs":Number(cls)<=8?"carriageway":null;
 if(!kind)continue;
 const lines=g.type==="LineString"?[g.coordinates]:g.type==="MultiLineString"?g.coordinates:undefined;
 const polygons=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:undefined;
 const admit=(component,piece,paths)=>{const key=f.sourceLayer+"-"+id+"-"+component+"-"+piece;
   if(groupIds.has(key))throw Error("Duplicate source identity "+key);groupIds.add(key);
   objects.push({key,kind,layer:f.sourceLayer,id,sourceIndex:f.sourceIndex??index,component,class:cls,paths});};
 if(lines) lines.forEach((line,n)=>clipLine(line.map(xy)).forEach((l,j)=>admit(n,j,[l])));
 if(polygons) polygons.forEach((poly,n)=>{const rings=poly.map(r=>clipRing(r.map(xy)));if(rings[0]?.length>=3)admit(n,0,rings.filter(r=>r.length>=3))});
}
if (!objects.some(x=>x.kind==="carriageway")||!objects.some(x=>x.kind==="crossing"))throw Error("No suitable street coverage");
const document={schema:"real-cities/street-1",tile,bounds,sourceSha256:digest,...(reference?{usage:"read-only-reference"}:{}),objects};
const out=fileURLToPath(new URL(reference?"./reference/survey-north.ts":"./chunks/15-21490-9903/streets/survey.ts",import.meta.url));
fs.mkdirSync(fileURLToPath(new URL(".",new URL(reference?"./reference/survey-north.ts":"./chunks/15-21490-9903/streets/survey.ts",import.meta.url))),{recursive:true});
/* Use a generated literal for cold-load type checking; no runtime connection to the source DB. */
fs.writeFileSync(out,'// Generated by capture-layout.mjs from a local authorized source. Do not edit by hand.\nimport type { StreetSurvey } from "'+(reference?"../street-surface":"../../../street-surface")+'";\nexport const survey: StreetSurvey = '+JSON.stringify(document,null,1)+';\n');
console.log("Owner",tile,"features",objects.length,"survey sha256",createHash("sha256").update(fs.readFileSync(out)).digest("hex"));
