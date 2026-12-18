import type {GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";

const minimumVertices=128;
const maximumVertices=1_048_576;
const maxProbeSteps=48;

function rigidCityBatch(m:GalleryMesh):boolean {
 return m.part.startsWith("realcity.") && m.material.startsWith("real-cities:") &&
  !m.skin && !m.colors && !m.flow && !m.surfaceMap && !m.fitRegion &&
  !m.opticalBeam && !m.scatteringShell && !m.background && !m.unlit &&
  (m.opacity??1)===1 && !m.surfaces?.some(range=>range.windowOpening!==undefined);
}

/**
 * Exact position and *authored normal* equality, using the underlying Float32
 * bits rather than epsilon/signed-zero folding. Stay within one plain rigid
 * material batch. Leaves coincident hard corners and distinct triangles alone.
 * The window renderer writes a second UV channel from windowOpening ranges
 * after validation: those batches, and every explicit per-vertex stream, are
 * deliberately exempt, as are all moving/skinned builds.
 */
function indexRigidBatch(m:GalleryMesh):GalleryMesh {
 const n=m.normals, positions=m.positions, count=positions.length/3, index=m.indices;
 if(!n || n.length!==positions.length || !Number.isInteger(count) ||
   count<minimumVertices || count>maximumVertices || !rigidCityBatch(m))return m;

 const pBits=new Uint32Array(positions.buffer,positions.byteOffset,positions.length);
 const nBits=new Uint32Array(n.buffer,n.byteOffset,n.length);
 // At most 50% occupancy, roughly 16 MiB scratch in the worst supported batch.
 // A pathological hash cluster aborts this batch without modifying it.
 const size=2**Math.ceil(Math.log2(count*2)),mask=size-1;
 const table=new Uint32Array(size),remap=new Uint32Array(count),source=new Uint32Array(count);
 let vertices=0;
 for(let old=0;old<count;old++){
  const a=old*3;
  let hash=Math.imul(pBits[a]!^(pBits[a]!>>>16),0x9e3779b1);
  hash=Math.imul(hash^pBits[a+1]!,0x85ebca77);
  hash=Math.imul(hash^pBits[a+2]!,0xc2b2ae3d);
  hash=Math.imul(hash^nBits[a]!,0x9e3779b1);
  hash=Math.imul(hash^nBits[a+1]!,0x85ebca77);
  hash=Math.imul(hash^nBits[a+2]!,0xc2b2ae3d);
  hash=Math.imul(hash^(hash>>>16),0x7feb352d);
  let slot=(hash^(hash>>>15))&mask, steps=0;
  while(true){
   const found=table[slot]!;
   if(found===0){
    remap[old]=vertices;source[vertices]=old;table[slot]=++vertices;
    break;
   }
   const b=source[found-1]!*3;
   if(pBits[a]===pBits[b] && pBits[a+1]===pBits[b+1] && pBits[a+2]===pBits[b+2] &&
      nBits[a]===nBits[b] && nBits[a+1]===nBits[b+1] && nBits[a+2]===nBits[b+2]){
    remap[old]=found-1;
    break;
   }
   if(++steps===maxProbeSteps)return m;
   slot=(slot+1)&mask;
  }
 }
 if(vertices===count)return m;

 const useU16=vertices<=65536;
 const indices=useU16?new Uint16Array(index.length):new Uint32Array(index.length);
 // Source streams are already legal, but do not mask an invalid original
 // index in a future caller: the Gallery validator must still see it.
 for(let i=0;i<index.length;i++){
  const v=index[i]!;
  if(v>=count)return m;
  indices[i]=remap[v]!;
 }
 const outputP=new Float32Array(vertices*3),outputN=new Float32Array(vertices*3);
 const outputPBits=new Uint32Array(outputP.buffer),outputNBits=new Uint32Array(outputN.buffer);
 for(let v=0;v<vertices;v++){
  const from=source[v]!*3,to=v*3;
  for(let j=0;j<3;j++){outputPBits[to+j]=pBits[from+j]!;outputNBits[to+j]=nBits[from+j]!;}
 }
 // Never update range offsets, ownership, triangle winding, material or stock.
 // firstIndex/indexCount refer to this index stream, not to vertex IDs.
 return {...m,positions:outputP,normals:outputN,indices};
}

/** Opt in only at the whole-city Gallery boundary, never on streamed cells. */
export function compactFullCity(model:GalleryModel):GalleryModel{
 if(model.rig || model.mechanisms || model.motionParents || model.fracture)return model;
 let changed=false;
 const meshes=model.meshes.map(m=>{const indexed=indexRigidBatch(m);changed ||= indexed!==m;return indexed;});
 return changed?{...model,meshes}:model;
}
