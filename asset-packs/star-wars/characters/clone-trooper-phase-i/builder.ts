import { previewClips } from "@scenurgy/animations-pack/clips";
import type { AssetRig, GalleryGeometryQuality, GalleryModel, GalleryMesh, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import type { Level, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { Atelier,type Paint } from "./forms";
import { fittedSkeleton,landmarks,nominalHeight,times } from "./rig";
import { helmet } from "./helmet";
import { torso } from "./torso";
import { limbs } from "./limbs";
import { stock,unpack,wearMap } from "./finish";

export const standard={height:1.82,crest:1,armorColor:0xe1e0d9,unitColor:0x516e59,wear:.82,seed:41,lod:"near"} as const;
export type Controls={height:number;crest:number;armorColor:number;unitColor:number;wear:number;seed:number;lod:"near"|"mid"|"far"};
const level={near:0,mid:1,far:2} as const;
const qual={eco:.77,standard:1,high:1.19,ultra:1.32} as const;
const pixels={eco:0,standard:128,hd:256,ultra:512} as const;
const sym=(s:string)=>parseSymbol("star-wars:"+s,"/clone-trooper/semantics");
const at=(s:number,p:V):V=>times(p,s);

/** Native, asset-owned, parametric assembly. No files are read; one requested
 * LOD and one appearance tier are built. @param p Admitted independent controls.
 * @param geometry Circle density multiplier independent of part-distance omissions.
 * @param finish Texture density independent of joints/indices. */
export class CloneTrooperPhaseOneBuilder {
  build(p:Controls,geometry:GalleryGeometryQuality="standard",finish:GalleryTextureQuality="standard"){
    const scale=p.height/nominalHeight,distance:Level=level[p.lod],a=new Atelier(scale,qual[geometry]);
    const anatomy=landmarks(),joints=fittedSkeleton(anatomy,scale);
    for(const j of joints)a.d.joint(j.id,j.parent<0?null:joints[j.parent]!.id,j.at);
    a.group("trooper",null,[0,.91,0]); torso(a);limbs(a,anatomy);helmet(a,p.crest);
    const head=joints.findIndex(j=>j.id==="head");
    const rig:AssetRig={joints,clips:previewClips(joints),channels:[],expressions:[],stature:p.height,
      focus:{joint:head,at:at(scale,[0,1.66,.018]),radius:.154*scale},
      attention:{joint:"head",yaw:.70,pitch:.32}};
    const regions=new Map(a.d.parts.map(part=>[part.id,part]));
    let triangles=0,bytes=0,slots=0; const meshes:GalleryMesh[]=[];
    for(const draw of a.d.render(distance,new AbortController().signal)) {
      if(!Object.hasOwn(stock,draw.id)||!draw.skin)throw Error("Unbound trooper finish "+draw.id);
      const role=draw.id as Paint,material=stock[role],substance=sym("substance."+material.substance);
      const surfaces=draw.surfaces.map(range=>{
        const part=regions.get(range.slot);if(!part||!part.parent)throw Error("Missing range owner "+range.slot);
        return {...range,part:part.id,sourcePart:part.parent,partType:sym("clone."+part.type),substance};
      });
      const map=wearMap(role,draw.positions,pixels[finish],p.wear,p.seed,scale);
      slots+=surfaces.length;triangles+=draw.indices.length/3;
      bytes+=draw.indices.byteLength+draw.positions.byteLength+draw.normals.byteLength+draw.skin.weights.byteLength+draw.skin.indices.byteLength+(map?map.rgba.byteLength+map.uv.byteLength:0);
      meshes.push({part:"trooper",surfaces,substance,material:"clone-phase-i."+role,
        color:unpack(role==="shell"?p.armorColor:role==="green"?p.unitColor:material.rgb),roughness:material.rough,metallic:material.metal,
        positions:draw.positions,normals:draw.normals,indices:draw.indices,skin:draw.skin,...(map?{surfaceMap:map}:{})});
    }
    const views=[
      ["front","Front", [0,1.0,3.8],[0,.91,0],.53,"pectoral-shell"],
      ["profile","Right profile", [-3.8,1.02,0],[0,.91,0],.53,"right-shoulder-bell"],
      ["left","Left profile", [3.8,1.02,0],[0,.91,0],.53,"left-shoulder-bell"],
      ["back","Back", [0,1.02,-3.8],[0,.91,0],.53,"back-instrument-case"],
      ["helmet","Helmet detail", [.31,1.70,.71],[0,1.652,.012],.49,"t-visor"],
      ["action","Three-quarter", [1.71,1.13,3.35],[0,.91,0],.54,"right-thigh-shell"]
    ] as const;
    const model:GalleryModel={rig,meshes,stage:{profile:"deck",floor:"matte",camera:[.32*scale,1.04*scale,3.80*scale,0,.91*scale,0,.54]},
      cameraLocations:views.map(([id,label,eye,target,fov,owner])=>({id,label,description:"Inspect the generated "+label.toLowerCase()+" in the common rig.",eye:at(scale,eye),target:at(scale,target),fov,owners:[owner]})),
      facts:{Triangles:triangles,"Geometry and finish bytes":bytes,"Surface ranges":slots,"Rig joints":joints.length,
        "Material draws":meshes.length,"Source":"Authored procedural sections","Distance tier":p.lod}};
    return {model,parts:a.d.parts.map(({id,type,parent,at})=>({id,type,parent,at}))};
  }
}
