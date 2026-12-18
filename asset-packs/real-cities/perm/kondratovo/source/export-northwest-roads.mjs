/** No network: inspect all source fragments in the frozen red selection before claiming a
 * single geographic owner; leave ambiguous cross-sector routes to the shared district. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),all=new Map,reg=[];
for(const tile of fs.readdirSync(path.join(root,'chunks')).filter(n=>/^15-\d+-\d+$/.test(n))){
 const f=path.join(root,'chunks',tile,'archive-inventory.json');if(!fs.existsSync(f))continue;
 for(const feature of JSON.parse(fs.readFileSync(f)).streets)if(feature.kind==='road'){
   const parts=all.get(feature.id)??[];parts.push({owner:tile.replaceAll('-','/'),feature});all.set(feature.id,parts);
 }
}
for(const [id,pieces] of [...all].sort(([a],[b])=>a.localeCompare(b))){
 const pts=pieces.flatMap(p=>p.feature.lines?.flat()??[]);
 if(!pts.length||!pts.every(([x,z])=>x*.01<(-.000587667*59168)&&z*.01>=(-.001069*111376.7)))continue;
 // All pieces lie in this sector regardless of orientation/arclength midpoint.
 const tile=pieces[0].owner.replaceAll('/','-'),d=path.join(root,'chunks',tile,'roads-nw');
 const extra=id==="19391052"?{heading:'import {withNorthwestMixedDrive} from "../../15-21490-9903/streets/northwest-mixed-drive";\n',before:"withNorthwestMixedDrive(",after:")"}:{heading:"",before:"",after:""};
 fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'r'+id+'.ts'),'import {northwestRoad} from "../../../construction/northwest-road";\n'+extra.heading+'export const road='+extra.before+'northwestRoad("'+id+'",'+JSON.stringify(pieces)+' as const)'+extra.after+';\n');
 reg.push('  "'+id+'":()=>import("../chunks/'+tile+'/roads-nw/r'+id+'").then(m=>m.road),');
}
fs.writeFileSync(path.join(root,'stream','roads-nw.ts'),'/** Standalone road cards; do not append these meshes over the same archive roads. */\nexport const northwestRoadInspectors={\n'+reg.join('\n')+'\n} as const;\n');
console.log(reg.length+' independently inspectable public-map road spans retained');
