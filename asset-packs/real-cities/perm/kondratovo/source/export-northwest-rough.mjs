/** Offline scalar/shape exporter for the northwest rough pass. The sports/education
 * classification and address number come from map records, not from photo guesses.
 * The existing audited, centimetre-quantized whole-group geometry is copied without
 * any remeshing. No panorama pixels, occupants, entrances, or personal data are emitted. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const mt=process.argv[2];if(!mt)throw new Error('Pass the local mapToGame checkout path');
const reviewed=new Set(['owners.generated.ts','accepted-addresses.generated.ts'].flatMap(n=>[...fs.readFileSync(path.join(root,'stream',n),'utf8').matchAll(/"(\d+)":\(\)=>/g)].map(m=>m[1])));
const write=(dest,src)=>{fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,src+'\n','utf8');};
const chunks=fs.readdirSync(path.join(root,'chunks')).filter(n=>/^15-\d+-\d+$/.test(n));
const tags=new Map,labels=new Map;
for(const c of chunks){const f=path.join(mt,'data','chunks','vector',...c.split('-'),).concat('.json');
 if(!fs.existsSync(f))continue;
 for(const v of JSON.parse(fs.readFileSync(f,'utf8')).features){
   const id=String(v.id);if(v.sourceLayer==='building'){const t=v.properties.ft_type_name;if(t)tags.set(id,t);}
   if(v.sourceLayer==='building_number'&&v.properties.name)labels.set(id,String(v.properties.name));
 }
}
if(process.argv[3]){
 const manifest=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
 for(const b of manifest.buildings){
   const numbers=[...new Set(b.addresses.filter(a=>a.method==='point-inside-unique-public-shell').map(a=>a.number))];
   if(numbers.length===1)labels.set(b.id,numbers[0]);else if(!numbers.length)labels.delete(b.id);
 }
}
const all=[];
for(const tile of chunks){
 const f=path.join(root,'chunks',tile,'archive-inventory.json');if(!fs.existsSync(f))continue;
 for(const g of JSON.parse(fs.readFileSync(f,'utf8')).buildings){
   const pts=g.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat())),x=pts.map(p=>p[0]),z=pts.map(p=>p[1]);
   const bounds=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
   const areas=g.parts.map(p=>p.polys.reduce((s,p)=>s+p.rings.reduce((a,r,ri)=>a+(ri===0?1:-1)*Math.abs(r.reduce((a,v,i)=>{const n=r[(i+1)%r.length];return a+v[0]*n[1]-v[1]*n[0]},0))*.00005,0),0));
   all.push({tile,g,x:(bounds[0]+bounds[2])*.005,z:(bounds[1]+bounds[3])*.005,t:tags.get(g.id)??'unknown',
     label:labels.get(g.id),floorplate:Math.max(...areas),h:Math.max(0,...g.parts.map(p=>p.h??0))});
 }
}
const nw=all.filter(o=>o.z>=(57.976415-57.977484)*111376.7&&o.x<(56.102473333-56.103061)*59168).sort((a,b)=>a.g.id.localeCompare(b.g.id));
const draft=nw.filter(o=>!reviewed.has(o.g.id));
// Even after partial street evidence is added, do not bring back speculative window grids on these buildings.
const screened=new Set(['3786344570','6798526304','1580473564','6798531424','1580456644','1580456674','1580473684']);
const ownerLines=[],rows=[];
for(const o of draft){
 const {tile,g,x,z,t,label,floorplate,h}=o,num=label??'';
 const ref=all.filter(p=>p.h>0&&p.t===t&&p.g.id!==g.id).sort((a,b)=>{
   const fit=p=>Math.abs(Math.log((1+p.floorplate)/(1+floorplate)))+.0001*Math.hypot(p.x-x,p.z-z);
   return fit(a)-fit(b)||a.g.id.localeCompare(b.g.id)
 }).slice(0,5);
 const heights=ref.map(p=>p.h).sort((a,b)=>a-b);
 const nullCount=g.parts.filter(p=>p.h==null||p.h<=0).length;
 // Do not turn a missing annex into a tower the height of the tallest neighbouring home.
 const provisional=nullCount&&heights.length?Math.min(h>0?Math.min(3,h):9,heights[Math.floor(heights.length/2)]):undefined;
 const profile={type:t,...(num?{number:num}:{}),...(provisional?{provisionalHeightM:provisional}:{}),
   ...(num&&floorplate>=45&&!screened.has(g.id)&&['urban-residential','urban-edu','urban-sport'].includes(t)?{inferBays:true}:{})};
 const photo=new Set(['1580473564','1580456644','3115924457','772955985','3115918087','1580474764','1580474964','1580475834','3904384920','1580607134','57228563']).has(g.id);
 const method=photo?'northwestPublicOwner':'roughOwner',helper=photo?'northwest-public-exteriors':'rough-owner';
 const rel='../chunks/'+tile+'/rough-nw/g'+g.id;
 const src='import {'+method+'} from "../../../construction/'+helper+'";\n'+
   '// Owner and part IDs/roof triangles are unchanged. Materials without witnesses are schematic.\n'+
   'export const owner='+method+'('+JSON.stringify({id:g.id,parts:g.parts})+' as const,'+JSON.stringify(profile)+','+JSON.stringify(tile.replaceAll('-','/'))+');';
 write(path.join(root,'chunks',tile,'rough-nw','g'+g.id+'.ts'),src);
 ownerLines.push('  "'+g.id+'":()=>import("'+rel+'").then(m=>m.owner),');
 rows.push({id:g.id,tile,type:t,number:num||null,x:+x.toFixed(2),z:+z.toFixed(2),parts:g.parts.length,sourceHeights:g.parts.map(p=>p.h),...(provisional?{provisionalHeightM:provisional,comparisonOwners:ref.map(z=>z.g.id)}:{}), ...(screened.has(g.id)&&!photo?{unresolved:'documented foreground/roof ambiguity; do not copy the neighbouring facade'}:{})});
}
write(path.join(root,'stream','rough-nw.ts'),'/** Loading one group never imports another building or a complete archive tile. */\nexport const northwestRoughOwners={\n'+ownerLines.join('\n')+'\n} as const;');
write(path.join(root,'source','northwest-rough-inventory.json'),JSON.stringify({sector:'NW',redSelection:nw.length,alreadyAuthored:nw.filter(o=>reviewed.has(o.g.id)).map(o=>o.g.id),drafts:rows},null,2));
console.log(JSON.stringify({sector:nw.length,preserved:nw.length-draft.length,newDrafts:draft.length,unknownHeight:draft.filter(o=>o.g.parts.some(p=>p.h==null)).length,types:[...new Set(draft.map(o=>o.t))]}));
