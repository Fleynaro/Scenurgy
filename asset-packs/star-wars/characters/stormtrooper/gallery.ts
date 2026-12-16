import type {GalleryBuilder,GalleryField,GalleryModel,GalleryValues} from "@scenurgy/asset-sdk";
import type {Survey} from "./builder";

/** Atlas-free appearance and geometry controls; the other gear providers
 * remain independent. Historically pinned spellings are kept outside this
 * developer-only preview. */
const neutral = {
  stature:1.82, armDrop:29, lod:"near",
  plateColor:0xdbdad3, fabricColor:0x24252b, visorColor:0x12171b,
  gloss:.62, wear:0,
} as const;
type FinishControl = "plateColor" | "fabricColor" | "visorColor";

/** @param key - Explicit packed sRGB control. @param label - Display name. */
const dye = (key:FinishControl,label:string):GalleryField=>({
  key,label,group:"Procedural finish",kind:"range",min:0,max:0xffffff,step:1,display:"color",
});
const fields = [
  {key:"stature",label:"Standing height",kind:"range", min:1.55,max:2.20,step:.01,unit:"m",group:"Body"},
  {key:"armDrop",label:"Lower arms from source rest",kind:"range", min:0,max:35,step:1,unit:"°",group:"Body"},
  {key:"lod",label:"Render detail",kind:"select",group:"Body",options:[
    {value:"near",label:"Near · Source detail"},{value:"mid",label:"Mid · Reduced stock"},
    {value:"far",label:"Far · Distance silhouette"},
  ]},
  dye("plateColor","Shell colour"),dye("fabricColor","Joint liner colour"),dye("visorColor","Lens colour"),
  {key:"gloss",label:"Shell gloss",kind:"range",min:0,max:1,step:.01,group:"Procedural finish"},
  {key:"wear",label:"Shell wear",kind:"range",min:0,max:1,step:.01,group:"Procedural finish"},
] satisfies readonly GalleryField[];

/** @param key - Required numeric control. @param values - Sparse editor draft.
 * @param low - Inclusive minimum. @param high - Inclusive maximum.
 * @param integer - Packed colours and angular pins cannot be fractional.
 * @returns Valid finite scalar, with absent values defaulted explicitly.
 */
function scalar(key:Exclude<keyof typeof neutral,"lod">,values:GalleryValues,low:number,high:number,integer=false){
  const v=values[key]??neutral[key];
  if(typeof v!=="number"||!Number.isFinite(v)||v<low||v>high||(integer&&!Number.isInteger(v)))
    throw Error("Invalid Stormtrooper control: "+key);
  return v;
}
const unpack = (rgb:number) => [(rgb>>>16&255)/255,(rgb>>>8&255)/255,(rgb&255)/255] as const;

/** @param load - Local Vite JSON module when a pinned stock survey exists.
 * @param values - Editable appearance independent of rig and source material.
 * @returns A native Gallery model, not signed World, equipment or actor state.
 */
async function build(load:()=>Promise<Survey>,values:GalleryValues):Promise<GalleryModel>{
  const lod = values.lod ?? neutral.lod;
  if(lod!=="near"&&lod!=="mid"&&lod!=="far")throw Error("Unknown Stormtrooper render tier");
  const [{StormtrooperBuilder},source]=await Promise.all([import("./builder"),load()]);
  const p={
    stature:scalar("stature",values,1.55,2.2),
    armDrop:scalar("armDrop",values,0,35,true),
    plateColor:scalar("plateColor",values,0,0xffffff,true),
    fabricColor:scalar("fabricColor",values,0,0xffffff,true),
    visorColor:scalar("visorColor",values,0,0xffffff,true),
    gloss:scalar("gloss",values,0,1),wear:scalar("wear",values,0,1),
  };
  const baked=new StormtrooperBuilder(source).build(p.stature,p.armDrop,lod);
  const surfaces = new Map(baked.parts.map(v=>[v.id,v]));
  let triangles=0,bytes=0;
  const colors:Readonly<Record<string,number>> = {plate:p.plateColor, lining:p.fabricColor, visor:p.visorColor};
  const meshes: GalleryModel["meshes"]=baked.geometry.map(({id,positions,normals,indices,skin,surfaces:ranges})=>{
    const finish=baked.finishes[id as keyof typeof baked.finishes];
    if(!finish)throw Error("Unknown native Gallery finish "+id);
    const isPlate=id==="plate";
    triangles+=indices.length/3;
    bytes+=positions.byteLength+normals.byteLength+indices.byteLength+(skin?skin.indices.byteLength+skin.weights.byteLength:0);
    return {
      positions,normals,indices,...(skin&&{skin}),part:"armor",material:"stormtrooper."+id,
      color:unpack(colors[id]??finish.rgb),
      roughness:isPlate ? .54 - .39*p.gloss : finish.roughness,
      metallic:"metalness" in finish?finish.metalness:0,
      ...(isPlate&&{weathering:p.wear,clearFinish:p.gloss*.48}),
      ...("detail" in finish&&{detail:finish.detail}),
      surfaces:ranges.map(r=>{
        const ref=surfaces.get(r.slot);
        if(!ref)throw Error("Native mesh lost its own surface "+r.slot);
        return {...r,part:ref.id};
      }),
    };
  });
  return {
    rig:baked.rig,meshes,
    stage:{profile:"deck",floor:"matte",camera:[.15,p.stature*.58,3.85,0,p.stature*.51,0,.57]},
    facts:{"Rig joints":baked.rig.joints.length,Triangles:triangles,"Mesh bytes":bytes,
      "Visible regions":meshes.reduce((n,m)=>n+(m.surfaces?.length??0),0),
      "Maximum endpoint move (mm)":Math.round(10000*baked.deviation)/10,LOD:lod,
      Source:"User-supplied local survey"},
  };
}

/** Provided by the loopback-only Vite preview plugin, never by this package. */
declare const __SCENURGY_HAS_LOCAL_STORMTROOPER__: boolean;

async function readLocalSurvey():Promise<Survey>{
  const result = await fetch("/__scenurgy/local/stormtrooper-survey",{
    mode:"same-origin",redirect:"error",cache:"no-store",
  });
  if(!result.ok)throw Error("Local Stormtrooper survey unavailable: "+result.status);
  return result.json() as Promise<Survey>;
}

/** Default, absent and production builds have no local card or survey import. */
export function localStormtrooper():readonly GalleryBuilder[]{
  if(!import.meta.env.DEV || typeof __SCENURGY_HAS_LOCAL_STORMTROOPER__==="undefined" ||
    !__SCENURGY_HAS_LOCAL_STORMTROOPER__)return [];
  let survey:Promise<Survey>|undefined;
  const load=()=>survey??=readLocalSurvey();
  return [{
    id:"stormtrooper-character",name:"Stormtrooper · local geometry",
    category:"Characters",rigged:true,
    description:"Rigged original shell preview with procedural white armor and segmented joints. Local development only.",
    tags:["Stormtrooper","Imperial","Armour","Humanoid","Walk"],
    fields,
    presets:[
      {name:"Classic white armour",description:"Source shell and standard neutral stance.",values:{...neutral}},
      {name:"Weathered field armour",description:"Aster-grey plate pigment, scuffed finish and dark gaskets.",
        values:{...neutral,plateColor:0xaaa69a,fabricColor:0x2f2928,visorColor:0x1d282c,gloss:.37,wear:.33}},
    ],
    build:(values)=>build(load,values),
  }];
}
