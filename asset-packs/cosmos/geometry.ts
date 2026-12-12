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
/** Derive area-weighted normals from actual displaced triangles, then weld UV seams and poles. */
function deriveNormals(positions:Float32Array,indices:Uint32Array,segments:number,rows:number):Float32Array {
 const normals=new Float32Array(positions.length);
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]!*3,b=indices[i+1]!*3,c=indices[i+2]!*3;
  const ux=positions[b]!-positions[a]!,uy=positions[b+1]!-positions[a+1]!,uz=positions[b+2]!-positions[a+2]!;
  const vx=positions[c]!-positions[a]!,vy=positions[c+1]!-positions[a+1]!,vz=positions[c+2]!-positions[a+2]!;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  for(const offset of [a,b,c]){normals[offset]=normals[offset]!+nx;normals[offset+1]=normals[offset+1]!+ny;normals[offset+2]=normals[offset+2]!+nz;}
 }
 const normalize=(offset:number)=>{
  const length=Math.hypot(normals[offset]!,normals[offset+1]!,normals[offset+2]!);
  if(length>1e-12){normals[offset]=normals[offset]!/length;normals[offset+1]=normals[offset+1]!/length;normals[offset+2]=normals[offset+2]!/length;}
  else {const x=positions[offset]!,y=positions[offset+1]!,z=positions[offset+2]!,r=Math.hypot(x,y,z)||1;normals[offset]=x/r;normals[offset+1]=y/r;normals[offset+2]=z/r;}
 };
 // UV seam vertices describe the same physical points but have distinct indices.
 for(let y=0;y<=rows;y++){
  const left=(y*(segments+1))*3,right=(y*(segments+1)+segments)*3;
  for(let axis=0;axis<3;axis++){const mean=(normals[left+axis]!+normals[right+axis]!)*0.5;normals[left+axis]=mean;normals[right+axis]=mean;}
 }
 // Every longitude at a pole shares one position; average their incident face normals.
 for(const row of [0,rows]){
  const sum:[number,number,number]=[0,0,0];
  for(let x=0;x<=segments;x++){const offset=(row*(segments+1)+x)*3;for(let axis=0;axis<3;axis++)sum[axis]=sum[axis]!+normals[offset+axis]!;}
  const length=Math.hypot(sum[0],sum[1],sum[2])||1;
  for(let x=0;x<=segments;x++){const offset=(row*(segments+1)+x)*3;for(let axis=0;axis<3;axis++)normals[offset+axis]=sum[axis]!/length;}
 }
 for(let i=0;i<normals.length;i+=3)normalize(i);
 return normals;
}

/** Validate seed identity before it participates in deterministic feature addressing. */
function validateSeed(seed:number):number {
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError("cosmos seed must be an unsigned 32-bit integer");
 return seed;
}

/** Five octave ridged relief; each octave halves amplitude and doubles frequency. */
export function cosmosRelief(d:CosmosVec3,seed:number,amplitude:number,frequency:number):number {
 let total=0,weight=0,scale=1,f=frequency;
 for(let octave=0;octave<5;octave++){const n=noise3(d[0],d[1],d[2],seed+octave*1013,f),ridge=1-Math.abs(n);total+=(n*0.68+(ridge*ridge-0.35)*0.32)*scale;weight+=scale;scale*=0.5;f*=2.03;}
 return amplitude*total/weight;
}
/** Indexed displaced sphere with direction-space relief and bounded tessellation. */
export function createCosmosSphere(o:{segments:number;seed:number;relief:number;frequency:number;lod?:0|1|2}):CosmosMesh {
 const base=assertCosmosCount("segments",o.segments,8,512),level=o.lod??0;
 if(level!==0&&level!==1&&level!==2)throw new RangeError("sphere LOD must be 0, 1 or 2");
 const lodScale=level===0?1:level===1?0.5:0.25,s=Math.max(8,Math.floor(base*lodScale)),rows=Math.max(4,Math.floor(s/2)),count=(s+1)*(rows+1);
 validateSeed(o.seed);assertCosmosRange("relief",o.relief,0,0.35);assertCosmosRange("frequency",o.frequency,0.01,512);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(s*rows*6);let p=0,t=0;
 for(let y=0;y<=rows;y++){const lat=Math.PI*(0.5-y/rows),cl=Math.cos(lat);for(let x=0;x<=s;x++){
  const lon=TAU*x/s,d:CosmosVec3=[cl*Math.cos(lon),Math.sin(lat),cl*Math.sin(lon)],r=1+cosmosRelief(d,o.seed,o.relief,o.frequency);
  positions[p]=d[0]*r;positions[p+1]=d[1]*r;positions[p+2]=d[2]*r;normals[p]=d[0];normals[p+1]=d[1];normals[p+2]=d[2];uvs[t]=x/s;uvs[t+1]=y/rows;p+=3;t+=2;
 }}
 let k=0;for(let y=0;y<rows;y++)for(let x=0;x<s;x++){const a=y*(s+1)+x,b=a+s+1;indices[k++]=a;indices[k++]=a+1;indices[k++]=b;indices[k++]=a+1;indices[k++]=b+1;indices[k++]=b;}
 return {positions,normals:deriveNormals(positions,indices,s,rows),uvs,indices};
}
/** Annular ribbon in XZ plane; ring radii are multiples of the primary radius. */
export function createCosmosRing(o:{innerRadius:number;outerRadius:number;segments:number;bands:number;seed:number;thickness:number;lod?:0|1|2}):CosmosMesh {
 const inner=assertCosmosRange("ring inner radius",o.innerRadius,1.001,8),outer=assertCosmosRange("ring outer radius",o.outerRadius,inner+0.001,12);
 const baseSegments=assertCosmosCount("ring segments",o.segments,16,1024),baseBands=assertCosmosCount("ring bands",o.bands,1,128),level=o.lod??0;
 if(level!==0&&level!==1&&level!==2)throw new RangeError("ring LOD must be 0, 1 or 2");
 const lodScale=level===0?1:level===1?0.5:0.25,s=Math.max(16,Math.floor(baseSegments*lodScale)),bands=Math.max(1,Math.floor(baseBands*lodScale)),count=(s+1)*(bands+1);
 validateSeed(o.seed);assertCosmosRange("ring thickness",o.thickness,0,0.2);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(s*bands*6);let p=0,t=0;
 for(let r=0;r<=bands;r++)for(let a=0;a<=s;a++){const radius=inner+(outer-inner)*r/bands,angle=TAU*a/s,ripple=(cosmosHash(o.seed,r,a)-0.5)*o.thickness*0.015;
  positions[p]=Math.cos(angle)*(radius+ripple);positions[p+1]=ripple;positions[p+2]=Math.sin(angle)*(radius+ripple);normals[p+1]=1;uvs[t]=a/s;uvs[t+1]=r/bands;p+=3;t+=2;}
 let q=0;for(let r=0;r<bands;r++)for(let a=0;a<s;a++){const i=r*(s+1)+a,j=i+s+1;indices[q++]=i;indices[q++]=i+1;indices[q++]=j;indices[q++]=i+1;indices[q++]=j+1;indices[q++]=j;}
 return {positions,normals,uvs,indices};
}
/** Ellipsoidal asteroid with multi-scale roughness and a crater-like scalar field. */
export function createCosmosAsteroid(o:{segments:number;seed:number;irregularity:number;elongation:CosmosVec3;craterDensity:number;lod:0|1|2}):CosmosMesh {
 const base=assertCosmosCount("asteroid segments",o.segments,8,384),rough=assertCosmosRange("irregularity",o.irregularity,0,0.45),craters=assertCosmosRange("crater density",o.craterDensity,0,1);
 validateSeed(o.seed);for(const [axis,value] of o.elongation.entries())assertCosmosRange("elongation "+axis,value,0.1,10);
 if(o.lod!==0&&o.lod!==1&&o.lod!==2)throw new RangeError("asteroid LOD must be 0, 1 or 2");
 const lodScale=o.lod===0?1:o.lod===1?0.62:0.3,segmentScale=o.lod===0?1:o.lod===1?0.66:0.33,s=Math.max(8,Math.floor(base*segmentScale));
 const rows=Math.floor(s/2),count=(s+1)*(rows+1),positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(s*rows*6);let p=0,t=0;
 for(let y=0;y<=rows;y++){const lat=Math.PI*(0.5-y/rows),cl=Math.cos(lat);for(let x=0;x<=s;x++){
  const lon=TAU*x/s,d:CosmosVec3=[cl*Math.cos(lon),Math.sin(lat),cl*Math.sin(lon)],n=cosmosRelief(d,o.seed,rough*lodScale,3.5);
  const crater=Math.pow(Math.max(0,noise3(d[0],d[1],d[2],o.seed^0x51ed,11)),8)*craters*0.08,r=1+n-crater;
  positions[p]=d[0]*r*o.elongation[0];positions[p+1]=d[1]*r*o.elongation[1];positions[p+2]=d[2]*r*o.elongation[2];
  normals[p]=d[0]/o.elongation[0];normals[p+1]=d[1]/o.elongation[1];normals[p+2]=d[2]/o.elongation[2];uvs[t]=x/s;uvs[t+1]=y/rows;p+=3;t+=2;
 }}
 let q=0;for(let y=0;y<rows;y++)for(let x=0;x<s;x++){const a=y*(s+1)+x,b=a+s+1;indices[q++]=a;indices[q++]=a+1;indices[q++]=b;indices[q++]=a+1;indices[q++]=b+1;indices[q++]=b;}
 return {positions,normals:deriveNormals(positions,indices,s,rows),uvs,indices};
}



export interface CosmosNebulaCloud extends CosmosPointCloud {
 readonly density:Float32Array;
 readonly temperatureK:Float32Array;
 readonly ionization:Float32Array;
}

/** Deterministic filament-and-clump point field for emission, reflection and dark nebula volumes. */
export function createCosmosNebulaCloud(o:{
 count:number;seed:number;radius:number;thickness:number;filaments:number;
 clumpiness:number;turbulence:number;dustOpacity:number;ionization:number;temperatureK:number;lod?:0|1|2;
}):CosmosNebulaCloud {
 validateSeed(o.seed);
 const baseCount=assertCosmosCount("nebula sample count",o.count,1,250_000),level=o.lod??0;
 if(level!==0&&level!==1&&level!==2)throw new RangeError("nebula LOD must be 0, 1 or 2");
 const scale=level===0?1:level===1?0.35:0.1,count=Math.max(1,Math.floor(baseCount*scale));
 const radius=assertCosmosRange("nebula radius",o.radius,0.01,1e6),thickness=assertCosmosRange("nebula thickness",o.thickness,0.0001,radius);
 const filaments=assertCosmosCount("nebula filaments",o.filaments,1,128),clump=assertCosmosRange("nebula clumpiness",o.clumpiness,0,1);
 const turbulence=assertCosmosRange("nebula turbulence",o.turbulence,0,1),dust=assertCosmosRange("nebula dust opacity",o.dustOpacity,0,1);
 const ionization=assertCosmosRange("nebula ionization",o.ionization,0,1),temperature=assertCosmosRange("nebula temperature",o.temperatureK,2.7,1e7);
 const positions=new Float32Array(count*3),sizes=new Float32Array(count),colours=new Float32Array(count*3);
 const density=new Float32Array(count),temperatureK=new Float32Array(count),ionField=new Float32Array(count);
 const bases=Array.from({length:filaments},(_,i)=>{
  const y=cosmosHash(o.seed,i,71)*2-1,phi=TAU*cosmosHash(o.seed,i,72),r=Math.sqrt(1-y*y);
  const axis:CosmosVec3=[r*Math.cos(phi),y,r*Math.sin(phi)];
  const helper:CosmosVec3=Math.abs(axis[1])<0.85?[0,1,0]:[1,0,0];
  const ux=axis[1]*helper[2]-axis[2]*helper[1],uy=axis[2]*helper[0]-axis[0]*helper[2],uz=axis[0]*helper[1]-axis[1]*helper[0];
  const ul=Math.hypot(ux,uy,uz)||1,u:CosmosVec3=[ux/ul,uy/ul,uz/ul];
  const v:CosmosVec3=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]];
  return {axis,u,v,phase:TAU*cosmosHash(o.seed,i,73)};
 });
 for(let i=0;i<count;i++){
  const filament=Math.floor(cosmosHash(o.seed,i,74)*filaments),basis=bases[filament]!;
  const along=cosmosHash(o.seed,i,75)*2-1,angle=TAU*cosmosHash(o.seed,i,76);
  // Rayleigh-distributed offsets concentrate samples near each filament axis; clumpiness widens its envelope.
  const gaussian=Math.sqrt(-2*Math.log(Math.max(1e-9,cosmosHash(o.seed,i,77))));
  const sigma=thickness*(0.008+clump*0.11),radial=gaussian*sigma;
  const wave=along*TAU*2+basis.phase,curve=Math.sin(wave)*radius*0.035*turbulence;
  const ca=Math.cos(angle)*radial,sa=Math.sin(angle)*radial;
  const x=basis.axis[0]*along*radius+basis.u[0]*(curve+ca)+basis.v[0]*sa;
  const y=basis.axis[1]*along*radius+basis.u[1]*(curve+ca)+basis.v[1]*sa;
  const z=basis.axis[2]*along*radius+basis.u[2]*(curve+ca)+basis.v[2]*sa;
  const localDensity=Math.exp(-(radial*radial)/(2*sigma*sigma))*(0.45+cosmosHash(o.seed,i,78)*0.55)*(1-dust*0.35);
  const thermal=temperature*(0.8+cosmosHash(o.seed,i,79)*0.4),ion=ionization*localDensity*(0.6+cosmosHash(o.seed,i,80)*0.4);
  positions[i*3]=x;positions[i*3+1]=y;positions[i*3+2]=z;sizes[i]=sigma*(1+cosmosHash(o.seed,i,81)*4);
  density[i]=localDensity;temperatureK[i]=thermal;ionField[i]=ion;
  const hot=Math.max(0,Math.min(1,thermal/30000)),warm=Math.max(0,Math.min(1,ion));
  colours[i*3]=0.35+0.65*hot;colours[i*3+1]=0.18+0.55*warm;colours[i*3+2]=0.32+0.68*(1-hot*0.5);
 }
 return {positions,sizes,colours,density,temperatureK,ionization:ionField};
}

export interface CosmosPlanetSurface extends CosmosMesh {
 readonly elevation:Float32Array;
 readonly temperature:Float32Array;
 readonly moisture:Float32Array;
 readonly oceanMask:Float32Array;
 readonly iceMask:Float32Array;
 /** Palette indices: ice, tundra, desert, grassland, forest, tropical, wetland, volcanic. */
 readonly biomeIndex:Uint8Array;
}

/** Build a rocky/ocean world with separate terrain, climate, hydrology and biome fields. */
export function createCosmosPlanetSurface(o:{
 segments:number;seed:number;relief:number;continentScale:number;oceanCoverage:number;
 mountainRuggedness:number;volcanism:number;craterDensity:number;polarIce:number;
 climateContrast:number;moisture:number;lod?:0|1|2;
}):CosmosPlanetSurface {
 validateSeed(o.seed);
 const coverage=assertCosmosRange("ocean coverage",o.oceanCoverage,0,1),relief=assertCosmosRange("planet relief",o.relief,0,0.12);
 const continentScale=assertCosmosRange("continent scale",o.continentScale,0.5,12),mountains=assertCosmosRange("mountain ruggedness",o.mountainRuggedness,0,1);
 const volcanism=assertCosmosRange("volcanism",o.volcanism,0,1),craters=assertCosmosRange("crater density",o.craterDensity,0,1);
 const polarIce=assertCosmosRange("polar ice",o.polarIce,0,1),climate=assertCosmosRange("climate contrast",o.climateContrast,0.1,2);
 const moistureBase=assertCosmosRange("moisture",o.moisture,0,1),level=o.lod??0;
 if(level!==0&&level!==1&&level!==2)throw new RangeError("planet LOD must be 0, 1 or 2");
 const base=assertCosmosCount("planet segments",o.segments,8,512),scale=level===0?1:level===1?0.5:0.25;
 const segments=Math.max(8,Math.floor(base*scale)),rows=Math.max(4,Math.floor(segments/2)),count=(segments+1)*(rows+1);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2),indices=new Uint32Array(segments*rows*6);
 const elevation=new Float32Array(count),temperature=new Float32Array(count),moisture=new Float32Array(count),oceanMask=new Float32Array(count),iceMask=new Float32Array(count),biomeIndex=new Uint8Array(count);
 const smooth=(a:number,b:number,x:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 let p=0,t=0;
 for(let y=0;y<=rows;y++){
  const latitude=Math.PI*(0.5-y/rows),cosLat=Math.cos(latitude);
  for(let x=0;x<=segments;x++){
   const longitude=TAU*x/segments,d:CosmosVec3=[cosLat*Math.cos(longitude),Math.sin(latitude),cosLat*Math.sin(longitude)];
   const continental=noise3(d[0],d[1],d[2],o.seed,continentScale),threshold=(coverage-0.5)*1.6;
   const land=smooth(threshold-0.12,threshold+0.12,continental);
   const ridge=1-Math.abs(noise3(d[0],d[1],d[2],o.seed^0x2c9277b5,18));
   const crater=Math.pow(Math.max(0,noise3(d[0],d[1],d[2],o.seed^0x51ed,29)),10)*craters;
   const volcanic=Math.pow(Math.max(0,noise3(d[0],d[1],d[2],o.seed^0x7f4a7c15,9)),5)*volcanism;
   const height=land*(relief*0.45+ridge*mountains*0.035)-(1-land)*0.018-crater*0.045+volcanic*0.028;
   const thermalNoise=noise3(d[0],d[1],d[2],o.seed^0x6d2b79f5,3);
   const temp=Math.max(0,Math.min(1,1-Math.abs(latitude)/Math.PI*2*climate+thermalNoise*0.12));
   const wet=Math.max(0,Math.min(1,moistureBase+noise3(d[0],d[1],d[2],o.seed^0x165667b1,7)*0.3+(1-land)*0.18));
   const ocean=1-smooth(-0.004,0.004,height),ice=Math.max(0,Math.min(1,smooth(0.45,0.9,Math.abs(latitude))*polarIce*(1-temp*0.45)));
   let biome=3;
   if(ice>0.45)biome=0;else if(temp<0.24)biome=1;else if(volcanic>0.12)biome=7;
   else if(ocean>0.6&&wet>0.72)biome=6;else if(wet<0.2&&temp>0.35)biome=2;
   else if(temp>0.72&&wet>0.58)biome=5;else if(wet>0.48)biome=4;
   const vertex=p/3,radius=1+height;
   positions[p]=d[0]*radius;positions[p+1]=d[1]*radius;positions[p+2]=d[2]*radius;
   uvs[t]=x/segments;uvs[t+1]=y/rows;elevation[vertex]=height;temperature[vertex]=temp;moisture[vertex]=wet;oceanMask[vertex]=ocean;iceMask[vertex]=ice;biomeIndex[vertex]=biome;
   p+=3;t+=2;
  }
 }
 let k=0;for(let y=0;y<rows;y++)for(let x=0;x<segments;x++){const a=y*(segments+1)+x,b=a+segments+1;indices[k++]=a;indices[k++]=a+1;indices[k++]=b;indices[k++]=a+1;indices[k++]=b+1;indices[k++]=b;}
 return {positions,normals:deriveNormals(positions,indices,segments,rows),uvs,indices,elevation,temperature,moisture,oceanMask,iceMask,biomeIndex};
}

export interface CosmosStarSurface extends CosmosMesh {
 /** Per-vertex relative photosphere temperature. 1 is the unspotted reference. */
 readonly temperatureFactor:Float32Array;
 /** Per-vertex magnetic activity mask, independent of rendered colour. */
 readonly magneticMask:Float32Array;
}

/** Photosphere surface fields for a star; corona and prominence volumes are separate assets. */
export function createCosmosStarSurface(o:{segments:number;seed:number;granulation:number;spotCoverage:number;magneticComplexity:number;lod?:0|1|2}):CosmosStarSurface {
 validateSeed(o.seed);
 const granulation=assertCosmosRange("stellar granulation",o.granulation,0,1);
 const coverage=assertCosmosRange("star spot coverage",o.spotCoverage,0,0.8);
 const magnetic=assertCosmosRange("magnetic complexity",o.magneticComplexity,0,1);
 const mesh=createCosmosSphere({segments:o.segments,seed:o.seed,relief:granulation*0.002,frequency:22,lod:o.lod??0});
 const count=mesh.positions.length/3,spotCount=coverage===0?0:Math.round(24+coverage*96),targetSpotArea=spotCount?coverage/spotCount:0;
 const baseSpotRadius=spotCount?Math.acos(1-2*targetSpotArea):0,spots:Array<{x:number;y:number;z:number;radius:number;strength:number}>=[];
 // Uniform sphere directions use a uniform polar cosine and azimuth, not uniform latitude.
 for(let i=0;i<spotCount;i++){
  const y=cosmosHash(o.seed,i,31)*2-1,angle=TAU*cosmosHash(o.seed,i,32),radial=Math.sqrt(Math.max(0,1-y*y));
  spots.push({x:radial*Math.cos(angle),y,z:radial*Math.sin(angle),radius:baseSpotRadius*(0.75+cosmosHash(o.seed,i,33)*0.5),strength:0.25+cosmosHash(o.seed,i,34)*0.45});
 }
 const temperatureFactor=new Float32Array(count),magneticMask=new Float32Array(count);
 for(let i=0;i<count;i++){
  const x=mesh.positions[i*3]!,y=mesh.positions[i*3+1]!,z=mesh.positions[i*3+2]!,length=Math.hypot(x,y,z)||1,dx=x/length,dy=y/length,dz=z/length;
  let darkness=0,field=0;
  for(const spot of spots){
   const dot=Math.max(-1,Math.min(1,dx*spot.x+dy*spot.y+dz*spot.z)),angle=Math.acos(dot);
   const influence=Math.exp(-(angle*angle)/(2*spot.radius*spot.radius))*spot.strength;
   darkness=Math.max(darkness,influence);field=Math.max(field,influence*(0.5+magnetic*0.5));
  }
  const gran=noise3(dx,dy,dz,o.seed^0x6d2b79f5,48);
  temperatureFactor[i]=Math.max(0.35,1-darkness*0.42+gran*granulation*0.025);
  magneticMask[i]=Math.min(1,field+Math.abs(gran)*magnetic*0.18);
 }
 return {...mesh,temperatureFactor,magneticMask};
}

export type CosmosGalaxyMorphology="spiral"|"barred-spiral"|"elliptical"|"lenticular"|"irregular"|"ring"|"dwarf";
/** Seeded galaxy population with morphology-specific spatial distributions; distances share caller units (ly or pc). */
export function createCosmosGalaxy(o:{count:number;seed:number;radius:number;thickness:number;arms:number;tightness:number;bulge:number;dust:number;morphology?:CosmosGalaxyMorphology;barLength?:number;lod?:0|1|2}):CosmosPointCloud {
 const baseCount=assertCosmosCount("galaxy population",o.count,1,250_000),level=o.lod??0;
 if(level!==0&&level!==1&&level!==2)throw new RangeError("galaxy LOD must be 0, 1 or 2");
 const populationScale=level===0?1:level===1?0.35:0.1,count=Math.max(1,Math.floor(baseCount*populationScale)),arms=assertCosmosCount("galaxy arms",o.arms,1,12),radius=assertCosmosRange("galaxy radius",o.radius,0.01,1_000_000),thickness=assertCosmosRange("galaxy thickness",o.thickness,0.0001,radius),tight=assertCosmosRange("arm tightness",o.tightness,0,1),bulge=assertCosmosRange("bulge",o.bulge,0,1),dust=assertCosmosRange("dust",o.dust,0,1);
 validateSeed(o.seed);
 const morphology=o.morphology??"spiral";
 if(!["spiral","barred-spiral","elliptical","lenticular","irregular","ring","dwarf"].includes(morphology))
  throw new RangeError("Unsupported galaxy morphology");
 const bar=assertCosmosRange("bar length",o.barLength??0.35,0,1);
 const positions=new Float32Array(count*3),sizes=new Float32Array(count),colours=new Float32Array(count*3);
 for(let i=0;i<count;i++){
  const u=cosmosHash(o.seed,i,1),v=cosmosHash(o.seed,i,2),w=cosmosHash(o.seed,i,3);
  const disk=Math.sqrt(u)*radius,core=Math.pow(u,1.8)*radius*bulge;
  let r=disk*(1-bulge*0.65)+core,angle=TAU*v,y=(cosmosHash(o.seed,i,5)-0.5)*thickness*(1-r/radius*0.35);
  if(morphology==="elliptical"||morphology==="dwarf"){
   // A concentrated spheroid uses uniform polar angle and a sublinear radial CDF.
   const mu=2*w-1,phi=TAU*v,rad=radius*Math.pow(u,morphology==="dwarf"?0.38:0.58)*(morphology==="dwarf"?0.28:1);
   const ring=Math.sqrt(Math.max(0,1-mu*mu));positions[i*3]=Math.cos(phi)*ring*rad;positions[i*3+1]=mu*rad*0.72;positions[i*3+2]=Math.sin(phi)*ring*rad;
  } else {
   if(morphology==="ring")r=radius*(0.72+0.25*Math.sqrt(u));
   if(morphology==="irregular")angle+= (cosmosHash(o.seed,i,8)-0.5)*1.8;
   if(morphology==="spiral"||morphology==="barred-spiral"){
    const arm=Math.floor(v*arms);
    angle=arm/arms*TAU+r/radius*(1.2+tight*7.5)+(w-0.5)*(0.35+dust);
   }
   if(morphology==="barred-spiral"&&r<radius*bar*0.5){
    // The bar aligns inner stars along the X axis; the spiral arms begin outside it.
    angle=angle<Math.PI/2||angle>Math.PI*1.5?0:Math.PI;
    y*=0.35;
   }
   if(morphology==="lenticular")y*=0.45;
   positions[i*3]=Math.cos(angle)*r;positions[i*3+1]=y;positions[i*3+2]=Math.sin(angle)*r;
  }
  sizes[i]=0.15+Math.pow(cosmosHash(o.seed,i,6),5)*1.8;
  const temp=cosmosHash(o.seed,i,7);colours[i*3]=0.78+temp*0.22;colours[i*3+1]=0.72+temp*0.25;colours[i*3+2]=0.66+temp*0.34;
 }
 return {positions,sizes,colours};
}
