import type {GalleryBuilder,GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";
import type {AreaTile,ArchiveBuilding} from "../area/types";
import archive from "../chunks/15-21490-9903/archive-inventory.json";
import {archiveDistrict} from "../area/draw";
import {nativeModel,cameraFromSurvey} from "../native-frame";
import {Survey} from "../../../construction/observed-model";
import {shopFiveOneHip} from "../chunks/15-21490-9903/surveyed-houses/shop-five-one-hip";
import {shopFiveAGrocer} from "../chunks/15-21490-9903/surveyed-houses/shop-five-a-grocer";
import {drape,onFoundation,type Box} from "./drape";
import {barycentric,finiteGridCandidates,relativeHeight,type EN} from "./field";
const tile=archive as unknown as AreaTile,box:Box=[114,-215,215,-113];
const h=(p:EN)=>{const n=relativeHeight(p[0],p[1]);if(n===undefined)throw Error("Study geometry outside the finite terrain crop");return n;};
/** Crossing each triangular interpolant edge once makes the pad bottom follow the raster
 * even between source façade vertices. This is a visible *diagnostic* foundation, not surveyed masonry. */
function breakpoints(a:EN,b:EN):EN[]{
 const cuts=new Set<number>([0,1]);const bb:Box=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
 for(const tri of finiteGridCandidates(bb)){const start=barycentric(tri,...a),end=barycentric(tri,...b);
 for(const j of [0,1,2] as const){const u=start[j]/(start[j]-end[j]);if(!(u>1e-7&&u<1-1e-7))continue;
 const t:EN=[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])];if(Math.min(...barycentric(tri,...t))>=-1e-8)cuts.add(+u.toFixed(10));}}
 return [...cuts].sort((x,y)=>x-y).map(u=>[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])]);
}
function flatTop(src:ArchiveBuilding):GalleryMesh{
 const p:number[]=[],ix:number[]=[];for(const part of src.parts)for(const poly of part.polys){const start=p.length/3;
 for(const v of [...poly.rings.flat(),...(poly.extra??[])])p.push(v[0]/100,0,v[1]/100);
 for(const n of poly.roof)ix.push(start+n);}
 return {part:"study-pad",material:"terrain-control",color:[.57,.55,.5],positions:new Float32Array(p),indices:new Uint16Array(ix)};
}
export function baseFor(src:ArchiveBuilding){const ground=drape(flatTop(src),box);if(!ground)throw Error("Missing DEM under "+src.id);
 const ys=Array.from(ground.positions).filter((_,i)=>i%3===1);const top=Math.max(...ys),bottom=Math.min(...ys),p:number[]=[],idx:number[]=[],normal:number[]=[];
 for(const part of src.parts)for(const poly of part.polys)for(const raw of poly.rings){const ring:EN[]=raw.map(q=>[q[0]/100,q[1]/100]);
 const signed=Math.sign(ring.reduce((s,q,i)=>s+q[0]*ring[(i+1)%ring.length]![1]-q[1]*ring[(i+1)%ring.length]![0],0));
 for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!,line=breakpoints(a,b);
 for(let n=0;n<line.length-1;n++){const u=line[n]!,v=line[n+1]!,dx=v[0]-u[0],dz=v[1]-u[1],l=Math.hypot(dx,dz);if(l<1e-6)continue;
 const minU=h(u)-.06,minV=h(v)-.06,k=p.length/3;p.push(u[0],top,u[1],v[0],top,v[1],u[0],minU,u[1],v[0],minV,v[1]);
 for(let j=0;j<4;j++)normal.push(signed*dz/l,0,-signed*dx/l);if(signed>0)idx.push(k,k+1,k+2,k+1,k+3,k+2);else idx.push(k,k+2,k+1,k+1,k+2,k+3);
 }}}return {top,bottom,skirt:{part:"study/foundation/"+src.id,material:"diagnostic-base-not-surveyed",color:[.47,.45,.419] as const,positions:new Float32Array(p),normals:new Float32Array(normal),indices:new Uint16Array(idx)}};
}
export function buildGroundStudy(ground:boolean,overhead=false):GalleryModel{
 const selected=archiveDistrict([{...tile,buildings:[]}],new Set(),false),m:GalleryMesh[]=[],facts:Record<string,string|number>={};
 const support:GalleryMesh={part:"study/support-not-surveyed",material:"neutral-diagnostic-ground",color:[.475,.463,.42],positions:new Float32Array([box[0],-.058,box[1],box[0],-.058,box[3],box[2],-.058,box[3],box[2],-.058,box[1]]),indices:new Uint16Array([0,1,2,0,2,3])};
 for(const piece of [support,...selected.meshes]){const q=drape(piece,box);if(!q)continue;
 if(!ground){const p=q.positions.slice();for(let i=0;i<p.length;i+=3)p[i+1]=p[i+1]!-h([p[i]!,p[i+2]!]);m.push({...q,positions:p,normals:new Float32Array(p.length).map((_,i)=>i%3===1?1:0)});}else m.push(q);}
 for(const [id,model] of [["105881347",shopFiveOneHip],["105883540",shopFiveAGrocer]] as const){
 const source=tile.buildings.find(b=>b.id===id)!;const d=new Survey("near");model.place(d,"panorama");const base=baseFor(source);
 const off=ground?base.top:0;for(const mesh of d.model().meshes)m.push({...onFoundation(mesh,off),part:"study/"+id+"/"+mesh.part});
 if(ground)m.push(base.skirt);facts["Model "+id+" rigid base / sampled range"]=[base.top,base.top-base.bottom].map(n=>n.toFixed(2)).join(" / ")+" m relative";}
 const eye:EN=overhead?[120,-121]:[138.048279,-136.880246],lift=ground?h(eye):0;
 return {...nativeModel({meshes:m}),facts:{...facts,"Source footprint":"Unchanged in ENU metres","Terrain":"Optional 1 arc-second archive crop. Datum and units not verified; assumes local metre deltas. No driveway-level accuracy."},stage:{profile:"landscape",floor:"none",sky:"day",cameraNear:.4,
 camera:cameraFromSurvey(eye[0],lift+(overhead?27:2.2),eye[1],overhead?135:142,overhead?-24:2,overhead?85:62,16/9)}};
}
export const groundStudyCard:GalleryBuilder={id:"perm-kondratovo-ground-study",name:"Кондратово · проверка крупного рельефа",category:"Пермь / Кондратово / Проверки",description:"Только два соседних магазина и настоящие покрытия вокруг них. Крупная сетка рельефа сравнивается с плоской сценой, а не подменяет модель всего района.",
 tags:["Пермь","Кондратово","рельеф","DEM"],fields:[{key:"relief",label:"Опорная поверхность",kind:"select",options:[{value:"coarse",label:"Рельеф архива · относительный"},{value:"flat",label:"Плоскость"}]},{key:"camera",label:"Ракурс",kind:"select",options:[{value:"above",label:"Сверху сбоку"},{value:"street",label:"Уличная станция"}]}],
 presets:[{name:"Проверка · рельеф",description:"Склоны по резервному растру; фундаменты диагностические.",values:{relief:"coarse",camera:"above"}},{name:"Проверка · плоский контроль",description:"Та же геометрия и камера, без вертикальной поправки.",values:{relief:"flat",camera:"above"}}],build:v=>buildGroundStudy(v.relief==="coarse",v.camera!=="street")};
