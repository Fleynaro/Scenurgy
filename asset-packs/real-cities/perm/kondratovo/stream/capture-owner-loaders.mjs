/** Compile thin import functions, NOT thousands of eagerly loaded house records. */
import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const base=fileURLToPath(new URL("../",import.meta.url)), dst=fileURLToPath(new URL(".",import.meta.url));
const picked=new Map();
function add(id,file,access){if(picked.has(String(id)))throw Error("duplicate owner "+id);picked.set(String(id),`()=>import("${file}").then(m=>${access})`);}
for(const name of fs.readdirSync(path.join(base,"chunks")).sort()){
 const d=path.join(base,"chunks",name,"surveyed-houses");if(!fs.existsSync(d))continue;
 for(const f of fs.readdirSync(d).filter(f=>f.endsWith(".ts")).sort()){
  if(f==="low-two-south.ts")continue; // only a partial photo, keep its shell provisional in the main scene
  const src=fs.readFileSync(path.join(d,f),"utf8"), exp=src.match(/export const (\w+)\s*=\s*(?:surveyedHouse|eastResidence|publicShop|ordinaryExterior)\(/u)?.[1];if(!exp)continue;
  const json=JSON.parse(fs.readFileSync(path.join(d,f.replace(".ts",".json")),"utf8"));add(json.group,"../chunks/"+name+"/surveyed-houses/"+f.slice(0,-3),"m."+exp+".place");
 }}
// Independent shops and houses with photographed non-parametric fronts use a separate ownership family.
for(const name of fs.readdirSync(path.join(base,"chunks")).sort())for(const family of ["observed-frontages","kama-frontages","southeast-public","west-photo-houses","kultura-side"]){
 const d=path.join(base,"chunks",name,family);if(!fs.existsSync(d))continue;
 for(const f of fs.readdirSync(d).filter(f=>f.endsWith(".ts")).sort()){
  const src=fs.readFileSync(path.join(d,f),"utf8"),exp=src.match(/export const (\w+)\s*=\s*observedFrontage\(/u)?.[1];if(!exp)continue;
  const json=JSON.parse(fs.readFileSync(path.join(d,f.replace(".ts",".source.json")),"utf8"));
  add(json.id,"../chunks/"+name+"/"+family+"/"+f.slice(0,-3),"m."+exp+".place");
 }}
const south="../chunks/15-21490-9903/",north="../chunks/15-21490-9902/";
add("105887111",south+"houses/number-four","m.placeFour");add("57228419",south+"houses/number-six-a","m.placeSixA");add("57228191",south+"houses/number-six","m.placeSix");
add("1580612844",north+"houses/number-eight/builder","m.placeEight");add("105887807",south+"houses/number-seven/builder","m.placeSeven");
add("105861801",south+"houses/residential-105861801","(s)=>m.drawRedResidence(s)");add("4165200289",north+"kiosk-4165200289","m.drawKiosk");
const type='import type {Survey} from "../../../construction/observed-model";\n';
fs.writeFileSync(path.join(dst,"owners.generated.ts"),type+'export type Place=(s:Survey,mode:"panorama"|"archive")=>unknown;\nexport const addressLoads:Record<string,()=>Promise<Place>>={\n'+[...picked].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,fn])=>" "+JSON.stringify(id)+":"+fn).join(",\n")+"\n};\n");
console.log("compiled",picked.size,"independent source groups including street fixture");