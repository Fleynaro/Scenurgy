/** Offline checked registry compiler. No archive, photos, service token or network required.
 * Changed house? Never retag an older address. Append exactly one approved module/symbol with
 * the existing native source group, then run this script, snapshot-catalog and address parity tests.
 * Critically, the optional lazy side refers to each source owner through a literal dynamic import;
 * the synchronous aggregate is not imported by spatial mode and cannot load a neighbourhood early. */
import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url)),check=process.argv.includes("--check");
const rows=JSON.parse(fs.readFileSync(path.join(root,"source/accepted-addresses.json"),"utf8"));
const baseline=fs.readFileSync(path.join(root,"stream/owners.generated.ts"),"utf8");
const unique=new Set(),modules=new Set(),all=new Set([...baseline.matchAll(/^\s*"(\d+)":\(\)=>import/gm)].map(m=>m[1]));
for(const row of rows){const [gid,rel,symbol,confidence]=row;
 if(!Array.isArray(row)||row.length<3||row.length>4||(confidence!==undefined&&confidence!=="partial"))throw Error("Unknown source-review status for "+gid);
 if(!/^\d+$/.test(gid)||!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(symbol)||
 !/^15-\d+-\d+\/[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/.test(rel))throw Error("Invalid accepted address "+gid);
 if(unique.has(gid)||all.has(gid)||modules.has(rel))throw Error("Duplicate source owner or builder: "+gid);
 unique.add(gid);modules.add(rel);
 const file=path.join(root,"chunks",rel);if(!fs.readFileSync(file+".ts","utf8").includes("export const "+symbol+"="))throw Error("Missing house export "+symbol);
 const source=JSON.parse(fs.readFileSync(file+".json","utf8"));
 if(String(source.group)!==gid)throw Error("Source group/house mismatch "+gid+" vs "+source.group);
}
rows.sort((a,b)=>a[0].localeCompare(b[0],"en"));
const confirmed=rows.filter(r=>r[3]!=="partial"),partial=rows.filter(r=>r[3]==="partial");
const warning="// Generated from accepted-addresses.json. See source/emit-accepted-addresses.mjs; do not edit.\n";
const list=warning+rows.map(([g,r,e],i)=>'import {'+e+' as h'+i+'} from "./'+r+'";').join('\n')+
 '\nimport type {Survey} from "../../../construction/observed-model";\nexport const acceptedAddressIds='+JSON.stringify(confirmed.map(r=>r[0]))+' as const;\nexport const partialAddressIds='+JSON.stringify(partial.map(r=>r[0]))+' as const;\n'+
 'const houses=['+rows.map((_,i)=>'h'+i).join(',')+'] as const;\nexport const acceptedAddressCards=houses.map(h=>h.card);\nexport function drawAcceptedAddresses(s:Survey,mode:"panorama"|"archive"){for(const h of houses)h.place(s,mode);return acceptedAddressIds.length;}\n';
const lazy=warning+'import type {Place} from "./owners.generated";\nexport const acceptedAddressLoads:Record<string,()=>Promise<Place>>={\n'+
 rows.map(([g,r,e])=>' "'+g+'":()=>import("../chunks/'+r+'").then(m=>m.'+e+'.place),').join('\n')+'\n};\nexport const partialSourceIds='+JSON.stringify(partial.map(r=>r[0]))+' as const;\n';
for(const [rel,body] of [["chunks/accepted-addresses.generated.ts",list],["stream/accepted-addresses.generated.ts",lazy]]){
 const file=path.join(root,rel);
 if(check){if(!fs.existsSync(file)||fs.readFileSync(file,"utf8").replace(/\r\n/g,"\n")!==body)throw Error("Stale "+rel);}else fs.writeFileSync(file,body,"utf8");
}
console.log(rows.length+" additionally accepted owners; static/lazy "+(check?"verified":"written"));
