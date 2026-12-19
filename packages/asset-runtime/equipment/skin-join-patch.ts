import { galleryFlowStride, type GalleryMesh, type VertexMorph } from "@scenurgy/asset-sdk";

export type SourceFace=readonly [number,number,number];
export type FaceWeights=readonly [number,number,number];
export type CutFace=readonly [FaceWeights,FaceWeights,FaceWeights];
export type CutCell={
  readonly chart:SourceFace;
  readonly draw:SourceFace;
  readonly cells:readonly CutFace[];
};
type PatchVertex={readonly from:SourceFace;readonly weights:FaceWeights};
const lanes=[0,1,2] as const;
type Span=NonNullable<GalleryMesh["surfaces"]>[number];
type Piece={readonly part:string;readonly span?:Span;readonly cuts:readonly CutCell[]};

function at<T>(rows:ArrayLike<T>,i:number):T{
  const value=rows[i];
  if(value===undefined)throw Error("Incomplete source waist patch stream");
  return value;
}

/** Emit only the small local portion of an existing skin draw, sharing
 * its actual texture and material. Original bind coordinates and atlas
 * references are interpolated on the original indexed triangle, never
 * re-projected into a new body or uploaded as an additional stock asset.
 * Dyadic weights deduplicate along stable source-chart edges; disjoint UV
 * islands keep their own existing vertex identity and cannot weld by XYZ. */
export function skinJoinPatch(mesh:GalleryMesh,pieces:readonly Piece[]):GalleryMesh|undefined{
  const vertices:PatchVertex[]=[],indices:number[]=[],surfaces:Span[]=[];
  const known=new Map<string,number>();
  for(const piece of pieces){
    const start=indices.length;
    for(const {chart,draw,cells} of piece.cuts)for(const face of cells)for(const weights of face){
      const key=lanes.filter(k=>weights[k]>0).map(k=>[chart[k],draw[k],weights[k]] as const)
        .sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(q=>q.join("/")).join("|");
      let vertex=known.get(key);
      if(vertex===undefined){
        vertex=vertices.length;known.set(key,vertex);vertices.push({from:draw,weights});
      }
      indices.push(vertex);
    }
    const count=indices.length-start;
    if(count&&piece.span)surfaces.push({...piece.span,firstIndex:start,indexCount:count});
  }
  if(!indices.length)return undefined;
  const weights=mesh.skin;
  if(!weights)throw Error("Missing original skin for a waist visibility patch");
  function vector(stream:Float32Array,width:number,normalize=false){
    const output=new Float32Array(vertices.length*width);
    for(const [i,{from,weights:mix}] of vertices.entries()){
      for(let j=0;j<width;j++)output[i*width+j]=lanes.reduce<number>((sum,k)=>sum+mix[k]*at(stream,from[k]*width+j),0);
      if(normalize){
        const start=i*width;
        const length=Math.hypot(...output.subarray(start,start+width));
        if(length>1e-8)for(let j=0;j<width;j++)output[start+j]=at(output,start+j)/length;
      }
    }
    return output;
  }
  const bone=new Float32Array(vertices.length*4), influence=new Float32Array(vertices.length*4);
  for(const [i,{from,weights:mix}] of vertices.entries()){
    const joints=new Map<number,number>();
    for(const k of lanes)for(let j=0;j<4;j++){
      const start=from[k]*4+j, w=at(weights.weights,start)*mix[k], id=at(weights.indices,start);
      if(w>0)joints.set(id,(joints.get(id)??0)+w);
    }
    const top=[...joints].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4),sum=top.reduce((n,[,w])=>n+w,0);
    if(!(sum>0))throw Error("Unbound original skin waist patch");
    for(const [j,[id,w]] of top.entries()){bone[i*4+j]=id;influence[i*4+j]=w/sum;}
  }
  function morph(input:VertexMorph){
    const lookup=new Map(Array.from(input.vertices,(id,k)=>[id,k]));
    const ids:number[]=[],deltas:number[]=[];
    for(const [i,{from,weights:mix}] of vertices.entries()){
      const q=lanes.map(j=>lanes.reduce<number>((sum,k)=>{
        const index=lookup.get(from[k]);
        return index===undefined?sum:sum+mix[k]*at(input.deltas,index*3+j);
      },0));
      if(q.some(x=>x!==0)){ids.push(i);deltas.push(...q);}
    }
    return ids.length?[{...input,vertices:Uint32Array.from(ids),deltas:Float32Array.from(deltas)}]:[];
  }
  const {surfaces:_, ...style}=mesh;
  return {...style, ...(surfaces.length?{surfaces}:{}),
    positions:vector(mesh.positions,3),
    ...(mesh.normals?{normals:vector(mesh.normals,3,true)}:{}),
    ...(mesh.colors?{colors:vector(mesh.colors,4)}:{}),
    ...(mesh.flow?{flow:vector(mesh.flow,galleryFlowStride(mesh.detail))}:{}),
    ...(mesh.surfaceMap?{surfaceMap:{...mesh.surfaceMap,uv:vector(mesh.surfaceMap.uv,2)}}:{}),
    indices:vertices.length>65535?Uint32Array.from(indices):Uint16Array.from(indices),
    skin:{indices:bone,weights:influence,morphs:weights.morphs.flatMap(morph)},
  };
}
