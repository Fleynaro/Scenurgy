/**
 * Deterministic renderer-neutral astronomical geometry.
 * Right-handed local frame: +Y north, +X prime meridian, +Z completes the frame.
 * Sphere coordinates are unit-radius; ring radii use primary-body radii.
 */
import {assertCosmosCount,assertCosmosRange} from "./parameters";
export type CosmosVec3=readonly [number,number,number];
export interface CosmosMesh {readonly positions:Float32Array;readonly normals:Float32Array;readonly uvs:Float32Array;readonly indices:Uint32Array}
export interface CosmosPointCloud {readonly positions:Float32Array;readonly sizes:Float32Array;readonly colours:Float32Array}
const TAU=Math.PI*2;
/** Address-based hash: generated features do not depend on evaluation order. */
export function cosmosHash(seed:number,a:number,b=0,c=0):number {
 let x=(seed^Math.imul(a+0x9e3779b9,0x85ebca6b)^Math.imul(b+0xc2b2ae35,0x27d4eb2f)^c)>>>0;
 x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>16;return (x>>>0)/0x1_0000_0000;
}
/** Trilinear smooth value noise sampled in direction space to avoid UV seam artifacts. */
function noise3(x:number,y:number,z:number,seed:number,frequency:number):number {
 const px=x*frequency,py=y*frequency,pz=z*frequency,ix=Math.floor(px),iy=Math.floor(py),iz=Math.floor(pz);
 const fade=(v:number)=>v*v*(3-2*v),sx=fade(px-ix),sy=fade(py-iy),sz=fade(pz-iz);
 const h=(a:number,b:number,c:number)=>cosmosHash(seed,ix+a,iy+b,iz+c)*2-1,mix=(a:number,b:number,t:number)=>a+(b-a)*t;
 const x00=mix(h(0,0,0),h(1,0,0),sx),x10=mix(h(0,1,0),h(1,1,0),sx),x01=mix(h(0,0,1),h(1,0,1),sx),x11=mix(h(0,1,1),h(1,1,1),sx);
 return mix(mix(x00,x10,sy),mix(x01,x11,sy),sz);
}
/** Five octave ridged relief; each octave halves amplitude and doubles frequency. */
export function cosmosRelief(d:CosmosVec3,seed:number,amplitude:number,frequency:number):number {
 let total=0,weight=0,scale=1,f=frequency;
 for(let octave=0;octave<5;octave++){const n=noise3(d[0],d[1],d[2],seed+octave*1013,f),ridge=1-Math.abs(n);total+=(n*0.68+(ridge*ridge-0.35)*0.32)*scale;weight+=scale;scale*=0.5;f*=2.03;}
 return amplitude*total/weight;
}
/** Indexed displaced sphere with direction-space relief and bounded tessellation. */
export function createCosmosSphere(o:{segments:number;seed:number;relief:number;frequency:number}):CosmosMesh {
 const s=assertCosmosCount("segments",o.segments,8,512),rows=Math.max(4,Math.floor(s/2)),count=(s+1)*(rows+1);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(s*rows*6);let p=0,t=0;
 for(let y=0;y<=rows;y++){const lat=Math.PI*(0.5-y/rows),cl=Math.cos(lat);for(let x=0;x<=s;x++){
  const lon=TAU*x/s,d:CosmosVec3=[cl*Math.cos(lon),Math.sin(lat),cl*Math.sin(lon)],r=1+cosmosRelief(d,o.seed,o.relief,o.frequency);
  positions[p]=d[0]*r;positions[p+1]=d[1]*r;positions[p+2]=d[2]*r;normals[p]=d[0];normals[p+1]=d[1];normals[p+2]=d[2];uvs[t]=x/s;uvs[t+1]=y/rows;p+=3;t+=2;
 }}
 let k=0;for(let y=0;y<rows;y++)for(let x=0;x<s;x++){const a=y*(s+1)+x,b=a+s+1;indices[k++]=a;indices[k++]=b;indices[k++]=a+1;indices[k++]=a+1;indices[k++]=b;indices[k++]=b+1;}
 return {positions,normals,uvs,indices};
}
/** Annular ribbon in XZ plane; ring radii are multiples of the primary radius. */
export function createCosmosRing(o:{innerRadius:number;outerRadius:number;segments:number;bands:number;seed:number;thickness:number}):CosmosMesh {
 const inner=assertCosmosRange("ring inner radius",o.innerRadius,1.001,8),outer=assertCosmosRange("ring outer radius",o.outerRadius,inner+0.001,12);
 const s=assertCosmosCount("ring segments",o.segments,16,1024),bands=assertCosmosCount("ring bands",o.bands,1,128),count=(s+1)*(bands+1);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(s*bands*6);let p=0,t=0;
 for(let r=0;r<=bands;r++)for(let a=0;a<=s;a++){const radius=inner+(outer-inner)*r/bands,angle=TAU*a/s,ripple=(cosmosHash(o.seed,r,a)-0.5)*o.thickness*0.015;
  positions[p]=Math.cos(angle)*(radius+ripple);positions[p+1]=ripple;positions[p+2]=Math.sin(angle)*(radius+ripple);normals[p+1]=1;uvs[t]=a/s;uvs[t+1]=r/bands;p+=3;t+=2;}
 let q=0;for(let r=0;r<bands;r++)for(let a=0;a<s;a++){const i=r*(s+1)+a,j=i+s+1;indices[q++]=i;indices[q++]=i+1;indices[q++]=j;indices[q++]=i+1;indices[q++]=j+1;indices[q++]=j;}
 return {positions,normals,uvs,indices};
}
/** Ellipsoidal asteroid with multi-scale roughness and a crater-like scalar field. */
export function createCosmosAsteroid(o:{segments:number;seed:number;irregularity:number;elongation:CosmosVec3;craterDensity:number;lod:0|1|2}):CosmosMesh {
 const s=assertCosmosCount("asteroid segments",o.segments,8,384),rough=assertCosmosRange("irregularity",o.irregularity,0,0.45),craters=assertCosmosRange("crater density",o.craterDensity,0,1);
 const rows=Math.floor(s/2),count=(s+1)*(rows+1),positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(s*rows*6),lod=[1,0.62,0.3][o.lod];let p=0,t=0;
 for(let y=0;y<=rows;y++){const lat=Math.PI*(0.5-y/rows),cl=Math.cos(lat);for(let x=0;x<=s;x++){
  const lon=TAU*x/s,d:CosmosVec3=[cl*Math.cos(lon),Math.sin(lat),cl*Math.sin(lon)],n=cosmosRelief(d,o.seed,rough*lod,3.5);
  const crater=Math.pow(Math.max(0,noise3(d[0],d[1],d[2],o.seed^0x51ed,11)),8)*craters*0.08,r=1+n-crater;
  positions[p]=d[0]*r*o.elongation[0];positions[p+1]=d[1]*r*o.elongation[1];positions[p+2]=d[2]*r*o.elongation[2];
  normals[p]=d[0]/o.elongation[0];normals[p+1]=d[1]/o.elongation[1];normals[p+2]=d[2]/o.elongation[2];uvs[t]=x/s;uvs[t+1]=y/rows;p+=3;t+=2;
 }}
 let q=0;for(let y=0;y<rows;y++)for(let x=0;x<s;x++){const a=y*(s+1)+x,b=a+s+1;indices[q++]=a;indices[q++]=b;indices[q++]=a+1;indices[q++]=a+1;indices[q++]=b;indices[q++]=b+1;}
 return {positions,normals,uvs,indices};
}
/** Seeded spiral galaxy population; radius/thickness share caller-selected units (ly or pc). */
export function createCosmosGalaxy(o:{count:number;seed:number;radius:number;thickness:number;arms:number;tightness:number;bulge:number;dust:number}):CosmosPointCloud {
 const count=assertCosmosCount("galaxy population",o.count,1,250_000),arms=assertCosmosCount("galaxy arms",o.arms,1,12),radius=assertCosmosRange("galaxy radius",o.radius,0.01,1_000_000),thickness=assertCosmosRange("galaxy thickness",o.thickness,0.0001,radius),tight=assertCosmosRange("arm tightness",o.tightness,0,1),bulge=assertCosmosRange("bulge",o.bulge,0,1),dust=assertCosmosRange("dust",o.dust,0,1);
 const positions=new Float32Array(count*3),sizes=new Float32Array(count),colours=new Float32Array(count*3);
 for(let i=0;i<count;i++){const u=cosmosHash(o.seed,i,1),v=cosmosHash(o.seed,i,2),w=cosmosHash(o.seed,i,3),disk=Math.sqrt(u)*radius,core=Math.pow(u,1.8)*radius*bulge,r=disk*(1-bulge*0.65)+core,arm=Math.floor(v*arms),angle=arm/arms*TAU+r/radius*(1.2+tight*7.5)+(w-0.5)*(0.35+dust);
  positions[i*3]=Math.cos(angle)*r;positions[i*3+1]=(cosmosHash(o.seed,i,5)-0.5)*thickness*(1-r/radius*0.35);positions[i*3+2]=Math.sin(angle)*r;sizes[i]=0.15+Math.pow(cosmosHash(o.seed,i,6),5)*1.8;
  const temp=cosmosHash(o.seed,i,7);colours[i*3]=0.78+temp*0.22;colours[i*3+1]=0.72+temp*0.25;colours[i*3+2]=0.66+temp*0.34;
 }
 return {positions,sizes,colours};
}
