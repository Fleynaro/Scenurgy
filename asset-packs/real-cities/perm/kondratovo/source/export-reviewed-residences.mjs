/** Local Scenurgy input compiler. Read the checked MapToGame area manifest and
 * only export named, in-scope residential groups. Retain exact VMap units and
 * drop everything but geometry, provenance and documented entrance anchors. */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
const [archiveRoot,areaManifest,...requestedFiles]=process.argv.slice(2);
if(!archiveRoot||!areaManifest)throw Error('Usage: node export-reviewed-residences.mjs MAPTOGAME AREA_BUILDINGS_MANIFEST');
const atlas=JSON.parse(fs.readFileSync(areaManifest,'utf8'));
if(atlas.schema!=='scenurgy.real-cities.area-building-inventory.v1')throw Error('Use the checked MapToGame area manifest');
const root=path.resolve(archiveRoot),N=16384,anchorTile=[21490,9902];
const requireAtArchive=createRequire(path.join(root,'package.json'));
const {default:earcut}=await import(pathToFileURL(requireAtArchive.resolve('earcut')).href);
const chunks=new Map();
function tile(key){
  if(chunks.has(key))return chunks.get(key);
  if(!/^15\/\d+\/\d+$/.test(key))throw Error('Invalid source address');
  const [,x,y]=key.split('/').map(Number);
  const doc=JSON.parse(fs.readFileSync(path.join(root,'data','chunks','vector','15',String(x),y+'.json'),'utf8'));
  if(doc.tile.x!==x||doc.tile.y!==y||doc.projection!=='yandex-mercator')throw Error('Unexpected source tile');
  const unit=([u,v])=>[Math.round((x-anchorTile[0]+u)*N),Math.round((y-anchorTile[1]+v)*N)];
  const a={doc,unit,x,y};chunks.set(key,a);return a;
}
const key=p=>p.join(',');
const area=ring=>ring.reduce((s,p,i)=>{const b=ring[(i+1)%ring.length];return s+p[0]*b[1]-p[1]*b[0];},0)/2;
function inside(p,ring){let odd=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];
 if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])odd=!odd;}return odd;}
function distance(p,a,b){const x=b[0]-a[0],z=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));
 return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*z);}
function closedRings(refs,group,part){
  const out=[],lines=[];
  for(const {tile:tk,index} of refs){
    const {doc,unit}=tile(tk),f=doc.features[index];
    if(f?.sourceLayer!=='building'||String(f.id)!==group||String(f.properties.feature_id)!==part)
      throw Error('Manifest stale: '+tk+'#'+index+'. Re-read the MapToGame inventory, do not substitute a nearby building.');
    const edges=f.properties.vmap_edges;
    if(edges){
      for(const path of JSON.parse(edges)){
        const line=path.map(unit);if(line.length<2)continue;
        // Documented tile clipping at U/V 16383 vs 16384. Snap only chain
        // endpoints to the immediately adjoining projected seam, not the shell.
        for(const p of [line[0],line.at(-1)])for(let c=0;c<2;c++){
          const seam=Math.round(p[c]/N)*N;if(Math.abs(p[c]-seam)<=1)p[c]=seam;
        }
        if(key(line[0])===key(line.at(-1)))out.push(line.slice(0,-1));else lines.push(line);
      }
    }else{
      const g=f.geometry;
      if(g.type!=='Polygon'&&g.type!=='MultiPolygon')throw Error('Unexpected source shell');
      for(const rings of g.type==='Polygon'?[g.coordinates]:g.coordinates)
        for(const r of rings)out.push(r.slice(0,-1).map(unit));
    }
  }
  while(lines.length){
    const ring=lines.shift();
    while(key(ring.at(-1))!==key(ring[0])){
      const end=key(ring.at(-1)),i=lines.findIndex(p=>key(p[0])===end||key(p.at(-1))===end);
      if(i<0)throw Error('Missing adjoining physical wall chain for '+group+'/'+part);
      const line=lines.splice(i,1)[0];ring.push(...(key(line[0])===end?line:line.reverse()).slice(1));
    }
    out.push(ring.slice(0,-1));
  }
  return out.map(r=>r.filter((p,i)=>key(p)!==key(r[(i+1)%r.length]))).filter(r=>r.length>=3&&Math.abs(area(r))>2)
    .sort((a,b)=>Math.abs(area(b))-Math.abs(area(a)));
}
const owners=[
 ['105880591','eight-a'],['105900457','eight-b'],['1580516314','twenty-two'],
 ['57228219','eight-west'],['57228228','twenty-west'],
 ['57227895','sixteen-west'],['57228042','eighteen-west'],['1580477284','thirty-five-a'],['1580478404','fifty-four',true],
 ['3303596845','two-one'],['105891198','four-east'],['105869731','nine-south'],['105867342','five-south'],['105902963','two-south'],
 ['105869863','seven-edge'],['105880519','twelve-south'],
 ['1580484734','low-two-south',true],
 ['57227979','eleven-karl-marx',true,true],
 ['57228192','two-crossroads',true,true],['57228040','one-painted-east',true,true],
 ['105861121','three-continuous-east'],['105869640','four-loggias-east'],['105885168','two-red-base-east'],
 ['57228551','one-b-terraces',true,true],
 ['2003425807','two-two-blue-tower',true,true],['3908350720','two-four-stepped'],
 ['772956065','three-north-tower'],['1580485474','eleven-low-gable',true,false,true],
 ['1580618124','two-a-brick-loggias'],
 ['1580487354','seventeen-low-hip',true],['1580487994','eleven-one-brick',true],
 ['1580484764','four-south-dormers',true,false,true],['5621080727','forty-six-light-roof',true],
 ['1580620164','shop-blue-two-four',true,true],['105881347','shop-five-one-hip',true,true],
 ['105883540','shop-five-a-grocer',true,true],['1580620244','shop-three-b-wood',true,true],
 ['105879489','shop-three-a-green',true,true],['6546942802','shop-low-grey-kiosk',true,true],
 ['5065282076','shop-brown-display',true,true],['4164977929','shop-brown-corner-kiosk',true,true],
 ['3695014464','north-nineteen-garages',true,false,false,true],
 ['1580613074','north-long-service-shell',true,false,false,true],
 ['1580615934','north-grey-low-brick',true,false,false,true],
 ['1580615994','north-banded-red-brick',true,false,false,true],
 ['57228590','north-one-a-public-hall',true,false,false,true],
 ['3319951865','north-blue-small-pavilion',true,false,false,true],
 ['105867266','north-blind-ochre-block',true,false,false,true],
 ['1580479574','forty-eight-zinc',true,false,true],['1580479504','fifty-pale-gable',true,false,true],
 ['6151909149','two-six-east-hip',true],
 ['3319952095','north-blue-hip-kiosk',true,true], ['6799052784','north-white-hip-outbuilding',true,false,false,true],
 ['1592679997','shop-five-b-split',true,false,false,true],
 ['1580473604','nw-seventeen-siding',true,false,false,false,true],
 ['2048267090','nw-seven-a-crossed',true],
 ['1580457014','nw-seven-brick',true,false,false,false,true],
 ['2048267370','nw-sixty-four-blue-gable',true],
 ['1580473654','nw-eighteen-green-ridge',true,false,false,false,true],
 ['1580473324','nw-thirteen-a-red-hip',true,false,false,false,true],
 ['6799072834','small-log-top',true,false,false,true],
 ['4346531936','small-rust-volume',true,false,false,true],
 ['3904205980','north-fifteen-a-hip',true,false,false,true],
 ['2048267340','short-grey-wing',true,false,false,true],
 ['4137120736','east-orange-street-box',true,false,false,true],
 ['1580387494','northeast-forty-one-ochre-hip',true,false,true],
 ['3530479445','northeast-forty-five-pale-gable',true],
 ['1580394464','two-g-brick-band-partial',true,false,false,true],
];
const verifiedPublicAncillaryTypes=new Set(['urban-structure','urban-public','urban-business-center']);
const selected=owners.map(([id,file,exteriorOnly=false,allowShopping=false,includeMappedOutbuildings=false,publicAncillary=false,missingHeight=false])=>{
 const b=atlas.buildings.find(x=>x.id===id);
 // Permit only a verified public shop to retain its exact stable ID when the
 // source itself supplies no street number. Do not derive fake address labels.
 const anonymousShop=exteriorOnly&&allowShopping&&b?.buildingTypes.length===1&&b.buildingTypes[0]==='urban-shopping';
 // Only the explicitly reviewed ordinary shapes in the roster, never a
 // civic/sensitive substitute, overnight service controls, or approach metadata.
 const authorizedAncillary=publicAncillary&&exteriorOnly&&b?.buildingTypes.length&&
   b.buildingTypes.every(k=>verifiedPublicAncillaryTypes.has(k));
 if(!b||b.boundary!=='confidently-inside'||(!b.addresses.length&&!anonymousShop&&!authorizedAncillary))
   throw Error('Owner is not a confirmed address or public shop in area: '+id);
 const parts=[];
 for(const p of b.parts){
  // Permit missing heights only on deliberately selected exterior-only
  // photo studies. Zero encodes plan rendering, not an inferred map elevation.
  const absent=missingHeight&&exteriorOnly&&p.sourceHeightM===null&&p.sourceHeightCandidatesM.every(h=>h===null);
  if(!absent&&(!(p.sourceHeightM>0)||p.sourceHeightCandidatesM.length!==1)||
    !(p.observedTypes.includes('urban-residential')||allowShopping&&p.observedTypes.includes('urban-shopping')||exteriorOnly&&includeMappedOutbuildings&&p.observedTypes.includes('urban-structure')||authorizedAncillary&&p.observedTypes.every(k=>verifiedPublicAncillaryTypes.has(k))))
    throw Error('Conflicting source height or building role for '+b.id+'/'+p.partId);
  const refs=p.fragments.map(x=>x.source), rings=closedRings(refs,b.id,p.partId), domains=[];
  for(const ring of rings){const d=domains.find(candidate=>inside(ring[0],candidate[0]));if(d)d.push(ring);else domains.push([ring]);}
  for(const [i,rings] of domains.entries()){
    const indexes=[];let count=rings[0].length;for(const r of rings.slice(1)){indexes.push(count);count+=r.length;}
    const points=rings.flat(),roof=earcut(points.flat(),indexes,2);
    const triangulated=roof.reduce((sum,a,i)=>i%3?sum:sum+Math.abs(area([points[a],points[roof[i+1]],points[roof[i+2]]])),0);
    if(!roof.length||Math.abs(triangulated-(Math.abs(area(rings[0]))-rings.slice(1).reduce((a,r)=>a+Math.abs(area(r)),0)))>.5)
      throw Error('Invalid roof for '+b.id+'/'+p.partId);
    parts.push({id:p.partId+(i?'-'+i:''),height:absent?0:p.sourceHeightM,
      ...(absent?{archiveHeightUnavailable:true}:{}),rings,roof,
      source:refs.map(r=>[r.tile,r.index,r.partId])});
  }
 }
 const number=b.addresses[0]?.number??'без номера',sourceLabel=b.addresses[0]?.source.id??id;return {
   file,exteriorOnly,id:'kondratovo-building-'+id,group:id,label:sourceLabel,number,ownerTile:b.ownerTile,anchorTile,units:N,parts,doors:[],
 };
});
// Assign each documented residential point to its nearest distinct exterior in
// the batch, only if it falls within 2 VMap-side placement uncertainties.
// Cut tiles are already joined above so this cannot stick a door on a tile seam.
for(const [tk,{doc,unit}] of chunks)for(const [index,f] of doc.features.entries()){
  if(f.sourceLayer!=='entrance'||f.properties.bld_ft_type_name!=='urban-residential'||f.geometry.type!=='Point')continue;
  const p=unit(f.geometry.coordinates);
  const near=selected.filter(b=>!b.exteriorOnly).flatMap(b=>b.parts.flatMap(part=>part.rings[0].map((a,i,r)=>[distance(p,a,r[(i+1)%r.length]),b,part.id,i])))
    .sort((a,b)=>a[0]-b[0]);
  const best=near[0];if(!best||best[0]*650.0607673622305/N>=.55)continue;
  if(near.some(r=>r[1]!==best[1]&&r[0]-best[0]<2))continue;
  best[1].doors.push({source:[tk,index,String(f.id)],point:p,part:best[2],edge:best[3]});
}
const only=new Set(requestedFiles);
for(const filename of only)if(!selected.some(x=>x.file===filename))throw Error('Unknown reviewed export: '+filename);
for(const {file,exteriorOnly:_,...record} of selected){
  if(only.size&&!only.has(file))continue;
  const name=record.ownerTile.replaceAll('/','-'), dest=fileURLToPath(new URL('../chunks/'+name+'/surveyed-houses/'+file+'.json',import.meta.url));
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(record)+'\n','utf8');
  console.log(record.group,record.number,name,record.parts.length,'volumes;',record.doors.length,'residential points');
}
