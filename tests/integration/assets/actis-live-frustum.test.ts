import {expect,it} from "vitest";
import {eta2Gallery,eta2FlightGallery} from "../../../asset-packs/star-wars/spacecraft/ships/eta-2-jedi-starfighter/gallery";
import type {Vec3} from "@scenurgy/contracts";
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function blocked(eye:Vec3,to:Vec3,a:Vec3,b:Vec3,c:Vec3){const d=sub(to,eye),u=sub(b,a),v=sub(c,a),h=cross(d,v),det=dot(u,h);if(Math.abs(det)<1e-10)return false;const rel=sub(eye,a),alpha=dot(rel,h)/det;if(alpha<0||alpha>1)return false;const q=cross(rel,u),beta=dot(d,q)/det;if(beta<0||alpha+beta>1)return false;const t=dot(v,q)/det;return t>1e-5&&t<.996;}
for(const [i,card] of [eta2Gallery,eta2FlightGallery].entries())it("preserves pilot visibility of the complete screen in edition "+i,async()=>{
 const m=await card.buildGeometry!({...card.presets[0]!.values,astromech:false,detailedCockpit:true,lod:"near"},{geometryQuality:"ultra"});
 const eye=m.cameraLocations!.find(c=>c.id==="actis-instruments")!.eye;
 const point=(p:Float32Array,n:number):Vec3=>[p[3*n]!,p[3*n+1]!,p[3*n+2]!];
 for(const screen of m.meshes.filter(z=>z.part.startsWith("actis.live.screen."))){
  const corners=Array.from(new Set(Array.from(screen.indices))).map(n=>point(screen.positions,n)),centre=[0,1,2].map(a=>corners.reduce((sum,c)=>sum+c[a]!,0)/corners.length) as [number,number,number];
  const probes=[centre,...corners.map(v=>v.map((x,j)=>.86*x+.14*centre[j]!) as [number,number,number])];
  for(const z of m.meshes){if(z===screen||z.opacity!==undefined&&z.opacity<.9||z.background)continue;const rows=z.surfaces??[{part:z.part,firstIndex:0,indexCount:z.indices.length}];
   for(const s of rows){let hit=false;for(let j=s.firstIndex;j<s.firstIndex+s.indexCount;j+=3){const a=point(z.positions,z.indices[j]!),b=point(z.positions,z.indices[j+1]!),c=point(z.positions,z.indices[j+2]!);if(probes.some(t=>blocked(eye,t,a,b,c))){hit=true;break;}}expect(hit,screen.part+" hidden by "+s.part).toBe(false);}
  }
 }
},45000);
