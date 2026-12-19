import {createHash} from "node:crypto";
import {registerHooks} from "node:module";
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from "node:fs";
import {join,resolve,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const [source,data,out]=process.argv.slice(2);
function verify(ok,what){if(!ok)throw Error(what);}
verify(source&&data&&out&&typeof registerHooks==="function"&&!existsSync(out),"Expected pinned source/data and fresh output");
const sourceRoot=realpathSync(source),dataRoot=realpathSync(data),output=resolve(out), sourceURL=pathToFileURL(sourceRoot+sep).href;
const read=path=>readFileSync(path);
const hash=raw=>createHash("sha256").update(raw).digest("hex");
const gitBlob=raw=>createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");
const bytes=v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength);
const codes=v=>bytes(v).toString("base64");
const signature={
 "catalog.json":"1bddfa1c401c26f7c59896420626940198e656048ae20302d430bc569eaddf6c",
 "base.pack":"5601a457a91e76c20ae11e02623724bcbf4d81dce58a3e039ae50decd67f296e",
 "targets.pack":"295500ca4d477cf74f0d2e39a85f2b090543005c591459032a1bf4384191ab12",
 "LICENSE.txt":"be48c8a008d5e7c4e7d6a4a8c8155cbf65c417af4dc02c89014640bb1e975dc1",
};
const input=new Map();
for(const [name,sha] of Object.entries(signature)){
 const raw=read(join(dataRoot,name));verify(hash(raw)===sha,"Wrong pinned data "+name);
 input.set(name,new Uint8Array(raw));
}
const sourceBlob={
 "src/core/params.ts":"9a117da6de2927ff13ec6e2f708f39e3551c439c",
 "src/core/garments/wrist.ts":"7cb2b1eb71ab23e3f0bd3057bafe6c6f22022e03",
 "src/core/garments/shell.ts":"858027c99d124655e2298137f481ad2105f7bf21",
 "src/core/garments/kit.ts":"f48f598fa4c836e9b26e2260c269a01d653456b9",
 "src/core/garments/body.ts":"de275b18ada3a11baf00d39309c43265b4505a59",
 "src/core/garments/ring.ts":"0baf822d6ec15f956980d448b0f3a5d2ebc753b3",
 "src/export/glb.ts":"ebd23a8e6d2a445f646ac8d42189c58d6ffd27bd",
};
for(const [name,sha] of Object.entries(sourceBlob))verify(gitBlob(read(join(sourceRoot,name)))===sha,"Wrong source file "+name);
const legal=read(join(sourceRoot,"LICENSE"));
verify(hash(legal)==="eb7c553424755856c7003c126019fe05bb3647e8d09e4b53cadff40edfe5739b"
      && legal.toString().includes("Characters you export"),"Missing exact garment-export grant");
const parameterSource=read(join(sourceRoot,"src/core/params.ts")).toString("utf8");
const age=parameterSource.match(/^export function ageToYears\(a: number\): number \{\n(?:[^\n]+\n)+?\}/m)?.[0];
verify(age&&age.includes("return 25 +"),"Cannot isolate exact original adult mapping");
const ageURL="data:text/javascript;base64,"+Buffer.from(age.replace("(a: number): number","(a)")).toString("base64");
const codecURL="data:text/javascript;base64,"+Buffer.from("import {gunzipSync as inflate} from 'node:zlib';export const gunzipSync=b=>Uint8Array.from(inflate(b,{maxOutputLength:40*1024*1024}));export const gzipSync=()=>{throw Error('Import gunzip only')};export const zlibSync=()=>{throw Error('No source textures')};").toString("base64");
const morphParent=new URL("src/core/attractiveness.ts",sourceURL).href;
const codecParents=new Set(["src/core/pack.ts","src/core/garments/textures.ts"].map(part=>new URL(part,sourceURL).href));
globalThis.fetch=()=>{throw Error("Only local pinned files are allowed")};
registerHooks({resolve(spec,ctx,next){
 const parent=ctx.parentURL??"";
 if(!parent.startsWith(sourceURL))return next(spec,ctx);
 if(spec==="fflate"&&codecParents.has(parent))return {url:codecURL,shortCircuit:true};
 if(spec==="./params"&&parent===morphParent)return {url:ageURL,shortCircuit:true};
 verify(spec.startsWith("."),"Unexpected dependency "+spec);
 const path=fileURLToPath(new URL(spec,parent));
 for(const candidate of [path,path+".ts",join(path,"index.ts")]){
  if(!existsSync(candidate)||!lstatSync(candidate).isFile())continue;
  const resolved=realpathSync(candidate);
  verify(resolved.startsWith(sourceRoot+sep)&&resolved.endsWith(".ts"),"Wrong module type");
  return next(pathToFileURL(resolved).href,ctx);
 }
 throw Error("No pinned TypeScript module for "+spec);
}});
const moduleAt=name=>import(new URL(name,sourceURL).href);
const {AssetLibrary}=await moduleAt("src/core/assets.ts");
const {vertexNormals}=await moduleAt("src/core/geometry.ts");
const {targetWeights,applyTargets}=await moduleAt("src/core/morph.ts");
const {makeBody,REGION}=await moduleAt("src/core/garments/body.ts");
const {MeshAssembler}=await moduleAt("src/core/mesh.ts");
const {exportGLB}=await moduleAt("src/export/glb.ts");
const params=Object.freeze({gender:1,age:.5,muscle:.5,weight:.5,height:.5,proportions:.7,attractiveness:.5,
 african:.34,asian:.33,caucasian:.33,breastSize:.5,breastFirmness:.5,modifiers:{}});
const lib=await new AssetLibrary({read:async name=>{
 const b=input.get(name);verify(b,"Unexpected requested asset "+name);return b;
}}).init();
const sliders=new Map(lib.catalog.sliders.flatMap(group=>group.sliders.map(s=>[s.id,s])));
const coords=applyTargets(lib,targetWeights(params,sliders));
const a=lib.base.arrays;
const whole={positions:coords,faceSizes:new Uint8Array(a.faceVerts.length/4).fill(4),
 faceVerts:a.faceVerts,faceUVs:a.faceUVs,uvs:a.uvs};
const body=makeBody(coords,vertexNormals(whole),a.regions,lib.base.meta.joints);
const path="src/core/garments/trades.ts", pin="dffcad4e301f887a38b9631360f476deb87a7da3";
const blob="14c82c216fe8e5a6593943500edea77779fe1e5a";
verify(gitBlob(read(join(sourceRoot,path)))===blob,"Wrong original Ara trades authoring source");
const {TRADES}=await moduleAt(path);
const item=TRADES.find(x=>x.id==="headphones");
verify(item?.label==="Over-ear headphones"&&item.slot==="acc","Wrong original source route");
const build=(color,color2)=>item.build({body,faceVerts:a.faceVerts,underwear:true,layered:{top:false,bottom:false},
 texture(){throw Error("Original headphones requested source textures");}}, {pattern:"solid",color,color2});
const original=build(item.color,item.color2), alt=build("#96909e","#527069");
verify(original.length===2&&alt.length===2,"Wrong material groups");
const roles=[
 {key:"shell",name:"Headphones",parts:[["cup.left",28,7],["cup.right",28,7],["arch",8,25]]},
 {key:"pads",name:"Headphone pads",parts:[["seal.left",10,26],["seal.right",10,26],["crown.pad",8,13]]},
];
const asm=new MeshAssembler();
const chunks=original.map(({mesh:m,material,...props},group)=>{
 const role=roles[group],fingerprints={};
 verify(material.name===role.name&&material.alpha==="opaque"&&!material.map&&!material.normalMap&&!material.roughnessMap&&!props.hides&&!props.hidesHair&&!m.skin,
   "Unexpected source part, mask, material, or rig");
 for(const key of ["positions","faceVerts","faceUVs","faceSizes","uvs"]){
   verify(bytes(m[key]).equals(bytes(alt[group].mesh[key])),"Dye changed original "+key);
   fingerprints[key]=hash(bytes(m[key]));
 }
 verify(m.faceSizes.every(n=>n===4)&&m.faceVerts.length===m.faceSizes.length*4&&m.faceUVs.length===m.faceVerts.length,
   "Expected original stock quad topology");
 let v=0,f=0;
 const parts=role.parts.map(([id,sides,stations])=>{
  const corners=sides*stations,quads=sides*(stations-1),first=v,start=f;
  v+=corners;f+=quads;
  for(let i=first;i<v;i++)verify([0,1,2].every(k=>Number.isFinite(m.positions[3*i+k])),"Non-finite source position");
  for(let q=start;q<f;q++)for(let k=0;k<4;k++){
   const c=m.faceVerts[4*q+k];
   verify(c>=first&&c<v,"Original semantic island range or order changed");
  }
  return {id,first,vertices:corners,start,quads,sides,stations};
 });
 verify(v*3===m.positions.length&&f===m.faceSizes.length,"Unaccounted original stock");
 const metres=Float32Array.from(m.positions,value=>value*.1);
 const area=(a,b,c)=>{
   const u=[0,1,2].map(k=>metres[3*b+k]-metres[3*a+k]),v=[0,1,2].map(k=>metres[3*c+k]-metres[3*a+k]);
   return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]);
 };
 let drawable=0;
 for(let i=0;i<m.faceVerts.length;i+=4){
  const [a,b,c,d]=m.faceVerts.slice(i,i+4);
  drawable+=Number(area(a,b,c)>1e-10)+Number(area(a,c,d)>1e-10);
 }
 asm.add({...m,positions:metres},material);
 return {id:role.key,name:role.name,parts,vertices:v,quads:f,drawable,zeroArea:2*f-drawable,finish:{
   color:material.color,roughness:material.roughness,metalness:material.metalness},fingerprints,streams:{
     positions:codes(metres),quads:codes(Uint16Array.from(m.faceVerts)),cornerUV:codes(Uint16Array.from(m.faceUVs)),uv:codes(m.uvs)}};
});
const glb=bytes(exportGLB(asm.build(),"Ara | "+item.label,new Map()));
const header=JSON.parse(glb.toString("utf8",20,20+glb.readUInt32LE(12)));
verify(!header.images?.length&&!header.animations?.length&&!header.skins?.length&&header.meshes.length===1&&header.meshes[0].primitives.length===2,
   "Expected two original texture-free exported primitives");
const bodyRefs={crown:body.L.crownY*.1,chin:body.L.chinY*.1,headZ:body.L.headZ*.1};
const sourceHash=hash(read(join(sourceRoot,path)));
const sourceMeta={pin,id:item.id,label:item.label,source:path,blob,sourceSha256:sourceHash,glbSha256:hash(glb),
  sourceData:signature,sourceLicenseSha256:hash(legal),reference:params,bodyRefs,
  masks:false,skin:false,images:false,geometryUnchangedByDye:true,groups:chunks.map(({streams,...meta})=>meta)};
mkdirSync(output,{mode:0o700});
writeFileSync(join(output,"headphones.ts"),"// Original Ara component corner streams; see source.json and the upstream export pin.\nexport default "+
 JSON.stringify({source:pin+":"+path+"#headphones",bodyRefs,parts:chunks.map(({fingerprints,...compile})=>compile)})+" as const;\n",{flag:"wx"});
writeFileSync(join(output,"source.json"),JSON.stringify(sourceMeta,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify(sourceMeta.groups.map(x=>[x.id,x.vertices,x.quads,x.drawable,x.zeroArea])),sourceMeta.glbSha256);
