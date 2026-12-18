/**
 * Offline extractor: no HTTP, collection work, archived imagery or geographic
 * database in the game runtime. Input: user's authorized mapToGame checkout.
 * Source x/y are normalized coordinates in the actual ellipsoidal archive tile,
 * never Web Mercator metres. Store exact VMap integer coordinates per wing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
if (!process.argv[2]) throw Error('Usage: node export-houses.mjs PATH_TO_MAPTOGAME');
const archive = path.resolve(process.argv[2]);
const requireAtArchive = createRequire(path.join(archive, 'package.json'));
const { default: earcut } = await import(pathToFileURL(requireAtArchive.resolve('earcut')).href);
const polyTile = row => JSON.parse(fs.readFileSync(path.join(archive,'data','chunks','vector','15','21490',row+'.json'), 'utf8'));
const rows = [9902,9903].map(row => [row,polyTile(row)]);
const step = 16384;
const home = (row, p) => [Math.round(p[0]*step),Math.round((row-9902+p[1])*step)];
const coordKey = p => p.join(',');
const area = ring => ring.reduce((s,p,i)=>{const a=ring[(i+1)%ring.length];return s+p[0]*a[1]-p[1]*a[0];},0)/2;
const inRing = (p,r) => {let odd=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])odd=!odd;}return odd;};
function distance(p,a,b) {
  const x=b[0]-a[0], y=b[1]-a[1], f=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));
  return Math.hypot(p[0]-a[0]-f*x,p[1]-a[1]-f*y);
}
function getRings(group) {
  const paths=[], closed=[];
  for(const [row,index,feature] of group){
    const edges=feature.properties.vmap_edges;
    if(edges){
      for(const path of JSON.parse(edges)){
        const line=path.map(p=>home(row,p));
        // Two tiles quantize the same boundary to n=16383 / n=16384.
        // Normalize only real edge-chain endpoints at that common seam.
        for(const p of [line[0],line.at(-1)]) if(Math.abs(p[1]-step)<=1) p[1]=step;
        if(coordKey(line[0])===coordKey(line.at(-1))) closed.push(line.slice(0,-1));else paths.push(line);
      }
    } else {
      const sets=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
      for(const rings of sets)for(const ring of rings)closed.push(ring.slice(0,-1).map(p=>home(row,p)));
    }
  }
  while(paths.length) {
    const ring=paths.pop();
    while(coordKey(ring[0])!==coordKey(ring.at(-1))){
      const end=coordKey(ring.at(-1));
      const i=paths.findIndex(line=>coordKey(line[0])===end||coordKey(line.at(-1))===end);
      if(i<0)throw Error('Missing neighboring source wing: '+JSON.stringify(group.map(x=>[x[0],x[1]])));
      let next=paths.splice(i,1)[0];if(coordKey(next[0])!==end)next=next.reverse();
      ring.push(...next.slice(1));
    }
    closed.push(ring.slice(0,-1));
  }
  return closed.map(r=>r.filter((p,i)=>coordKey(p)!==coordKey(r[(i+1)%r.length]))).filter(r=>r.length>=3&&Math.abs(area(r))>2);
}
const atlas=[
  {id:'karl-marx-4',group:'105887111',label:'57228420',number:'4'},
  {id:'karl-marx-6',group:'57228191',label:'57228191',number:'6',exteriorOnly:true},
  {id:'karl-marx-6a',group:'57228419',label:'57228419',number:'6А'},
];
for(const config of atlas){
  const groups=new Map(),parts=[],doors=[],symbols=new Map();
  for(const [row,ch] of rows){
    for(const [index,f] of ch.features.entries()) {
      if(f.sourceLayer==='building' && String(f.id)===config.group){
        const part=String(f.properties.feature_id);if(!groups.has(part))groups.set(part,[]);groups.get(part).push([row,index,f]);
      }
      if(f.sourceLayer==='building_number'&&String(f.id)===config.label)symbols.set(row+':'+index,{source:[row,index,String(f.id)],point:home(row,f.geometry.coordinates)});
    }
  }
  for(const [id,group] of [...groups].sort(([a],[b])=>a.localeCompare(b))) {
    const rings=getRings(group).sort((a,b)=>Math.abs(area(b))-Math.abs(area(a)));
    const domains=[];
    for(const ring of rings) {
      const target=domains.find(d=>inRing(ring[0],d[0])); if(target)target.push(ring);else domains.push([ring]);
    }
    for(const [k,d] of domains.entries()){
      const shell=d[0],holes=d.slice(1),all=d.flat(),offsets=[];let offset=shell.length;
      for(const h of holes){offsets.push(offset);offset+=h.length;}
      const tris=earcut(all.flat(),offsets,2);
      const measured=tris.reduce((sum,idx,i)=> i%3!==0?sum: sum+Math.abs(area([all[idx],all[tris[i+1]],all[tris[i+2]]])),0);
      const expected=Math.abs(area(shell))-holes.reduce((s,h)=>s+Math.abs(area(h)),0);
      if(!tris.length||Math.abs(measured-expected)>.5)throw Error('Roof did not cover source '+id);
      parts.push({id:id+(k?'-'+k:''),height:group[0][2].properties.height??0,rings:d,roof:tris,source:group.map(([r,i])=>[r,i])});
    }
  }
  // An entrance record has no building FK. Require a residential record very
  // near a true exterior edge AND below the source uncertainty; never use an
  // adjacent feature (or a road/rail entrance). Preserve the source position.
  if(!config.exteriorOnly)for(const [row,ch] of rows)for(const [index,f] of ch.features.entries()){
    if(f.sourceLayer!=='entrance'||f.properties.bld_ft_type_name!=='urban-residential'||f.geometry.type!=='Point')continue;
    const p=home(row,f.geometry.coordinates);
    const matches=parts.flatMap(part=>part.rings[0].map((a,i,r)=>[distance(p,a,r[(i+1)%r.length]),part.id,i])).sort((a,b)=>a[0]-b[0]);
    if(matches[0]?.[0]*650.0607673622305/step<.65)doors.push({source:[row,index,String(f.id)],no:String(f.properties.name??''),point:p,part:matches[0][1],edge:matches[0][2]});
  }
  if(!parts.length||!symbols.size)throw Error('No matching actual address/shell: '+config.id);
  const out={...config,edition:'yandex-vmap-z15',anchorTile:[21490,9902],units:step,address:[...symbols.values()],parts,doors};
  const dest=fileURLToPath(new URL('../chunks/15-21490-9903/houses/'+config.id+'.json',import.meta.url));
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(out)+'\n');
  console.log(config.id,parts.map(p=>[p.id,p.height,p.rings[0].length]),doors.length,'residential entrances');
}

