import type {
  GalleryBuildContext,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import {
  buildGalleryProvider,
  galleryArticulation,
  type GalleryFinish,
  type GalleryJoint,
} from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { across, add, front, mul, radians } from "../../shared/sheet-metal";
import { linkNimbus } from "./builder";
import { deploy, fold, frame, scale, settle, sides } from "./drawing";
import { nimbusName, nimbusSymbols, paint, type Finish } from "./identity";
import { decodeNimbusParameters, nimbusDefaults, nimbusFields, type NimbusControls as P } from "./parameters";

const engine=2.62;
const dashboard={cyan:{rgb:0x74eafe,emission:1.37},amber:{rgb:0xffad46,emission:1.12}};
/** @param p - Intrinsic artwork; no baked highlights or footprint shadows.
 * @returns Material swatches keyed by the same names as construction slots. */
export function nimbusFinishes(p:P){
  const wear=p.wear/100, shine=p.polish/100;
  const enamel=(rgb:number):GalleryFinish=>({rgb,stock:"enamel",stockStrength:.78,metallic:.16,
    roughness:.63-.31*shine,weathering:wear,weatheringScale:.43,clearFinish:.48*shine});
  const alloy=(rgb:number):GalleryFinish=>({...platedAlloy(rgb,shine,wear*.66),stock:"metal",stockStrength:.67,weatheringScale:.39});
  const lit=(rgb:number,emission:number,brightness:number):GalleryFinish=>({
    rgb:brightness?rgb:0x172025,roughness:.24,emission:emission*brightness/100,
  });
  const finishes:Record<Finish,GalleryFinish>={
    shell:enamel(p.enamel),band:enamel(p.band),trim:alloy(0xb1afa6),steel:alloy(0x787d80),
    panel:alloy(p.panel),dark:alloy(0x32333a),black:{rgb:0x12151c,roughness:.77},marker:enamel(p.marker),
    fabric:{rgb:p.cushion,roughness:.856},glass:{rgb:p.glass,opacity:p.opacity/100,roughness:.104,metallic:.075,clearFinish:.78},
    cyan:lit(dashboard.cyan.rgb,dashboard.cyan.emission,p.instruments),
    amber:lit(dashboard.amber.rgb,dashboard.amber.emission,p.instruments),
    glow:lit(p.light,engine,p.power),
  };
  return Object.fromEntries(Object.entries(finishes).map(([key,value])=>[paint(key as Finish),value]));
}
/** Isolated manifest; never mutate the application worker registry. */
export async function nimbusInspectionManifest(){
  const {starWarsManifest}=await import("../../../worker-assets");
  return {...starWarsManifest,version:"1.18.0-nimbus.1",symbols:[...starWarsManifest.symbols,...nimbusSymbols]};
}
/** Live controls are deltas from the artwork, not a second recipe build.
 * For each blade and leg apply its hinge FIRST in the elevated drawing
 * frame, then translate that whole chain to the landing datum. For the
 * independently controlled canopy the common fall is a parent motion.
 * @param p - Includes a possibly partially deployed starting pose. */
function joints(p:P){
  const f=frame(p), k=scale(p), lift=3.9-f.h;
  const fall={kind:"translate",delta:mul([0,-f.lift,0],k),phase:settle} as const;
  const groups:GalleryJoint["motions"][number][]=[{root:"keel",...fall}];
  const hinge=(root:string,pivot:typeof f.hinge,radians:number,phase:readonly [number,number])=>{
    groups.push({root,kind:"hinge",axis:across,pivot:mul(add(pivot,[0,lift,0]),k),radians,phase},{root,...fall});
  };
  for(const d of sides)for(const e of sides){
    const blade=f.blade(d,e);
    hinge(blade.id,blade.pivot,blade.swing,fold);
  }
  for(const leg of f.legs)hinge(leg.id+".leg",leg.top,-leg.travel,deploy);
  return galleryArticulation([
    {id:"park",label:"Fold wings and land",initial:p.park/100,durationTicks:168,
      endpointLabels:["Flight","Parked"],motions:groups,fixed:["canopy"]},
    {id:"hatch",label:"Cockpit canopy",initial:p.canopy/80,durationTicks:52,
      endpointLabels:["Closed","Open"],motions:[{root:"canopy",kind:"hinge",axis:front,pivot:mul(f.hinge,k),radians:radians(-80)}]},
  ]);
}
/** @param values - Checked gallery fields. @param context - Independent curve
 * budget. @returns The live model; omitted instrument faces cannot be lit. */
async function build(values:GalleryValues,context?:GalleryBuildContext):Promise<GalleryModel>{
  const {lod="near",...raw}=values, p=decodeNimbusParameters(raw);
  const level=levels.findIndex(row=>row.value===lod);
  if(level<0)throw RangeError("Invalid Nimbus detail");
  const motion=joints(p);
  const model=motion.publish(await buildGalleryProvider(await nimbusInspectionManifest(),linkNimbus,
    p,level,p.detailSeed,nimbusFinishes(p),undefined,"standard",(construction) => {
      motion.capture(construction);
    },context?.geometryQuality));
  const hatch=model.mechanisms?.controls.find(c=>c.id==="hatch");
  if(!hatch)throw Error("Missing drawn Nimbus canopy");
  const panels=p.detailedCockpit?["nimbus.live.lamp.damage","nimbus.live.lamp.threat","nimbus.live.lamp.boost"]:["instrument0.readout","instrument1.readout","instrument2.readout","instrument3.readout"];
  if(!p.detailedCockpit && level===0 && p.displays)for(const side of ["port","starboard"])for(let i=0;i<8;i++)panels.push(side+".display.bar"+String(i));
  return {
    ...model,
    ...(p.detailedCockpit && level<2?{cameraLocations:[{id:"nimbus-instruments",label:"Pilot instruments",description:"Ahead of the Nimbus pilot cushion, looking over the optical repeater and engine tape.",eye:mul(frame(p).eye,scale(p)),target:mul(frame(p).at(0,.421,-.38),scale(p)),fov:1.04,owners:["nimbus.live.stick"]}]}:{}),
    motionParents:hatch.outputs.map(({part})=>({part,parent:"keel"})),
    emissionControls:[
      {kind:"emission",id:"power",path:["engines"],label:"Engine power",durationTicks:30,initial:p.power/100,
        coldReflectance:.043,ratings:[{material:paint("glow"),emission:engine,rgb:p.light}],parts:["top.light","bottom.light"]},
      ...(level<2?[{kind:"emission" as const,id:"light",path:["cockpit"],label:"Panel lighting",durationTicks:14,initial:p.instruments/100,
        coldReflectance:.055,ratings:[{material:paint("cyan"),...dashboard.cyan},{material:paint("amber"),...dashboard.amber}],parts:panels}]:[]),
    ],
  };
}
/** Presets are fully editable examples, never branches in the drawing. */
const preset=(name:string,description:string,patch:Partial<P>={})=>({
  name,description,values:{...nimbusDefaults,...patch,lod:"near"},
});
export const nimbusGallery={
  id:"alpha3-vwing",name:nimbusName,category:"Vehicles",featured:true,
  description:"Single-seat wedge with four folding radiator vanes, three landing shoes and a detailed pilot well.",
  tags:["Star Wars","Republic","Imperial","V-wing","Alpha-3","Nimbus","Starfighter","Spacecraft"],
  fields:[...nimbusFields,{key:"lod",kind:"select",label:"Geometry detail",group:"Representation",options:levels}],
  previousSettings:[{fields:[...nimbusFields.filter(f=>f.key!=="detailedCockpit"),{key:"lod",kind:"select",label:"Geometry detail",group:"Representation",options:levels}],additions:{detailedCockpit:false}}],
  presets:[
    preset("Republic · Escort","Oxide red hub covers and four flight vanes."),
    preset("Republic · On deck","Aft-folded panels, open canopy and three shoes.",{park:100,canopy:80,power:0,wear:36,polish:63}),
    preset("Imperial · Patrol","Two-tone grey striping and unmarked shoulders.",{
      band:0x676e72,enamel:0xb6baba,panel:0x3b3c41,crest:false,spokes:8,span:95,bands:6,ribsAft:18,
      light:0xff7542,wear:23,polish:66,cushion:0x363634,detailSeed:913,
    }),
    preset("Depot · Servicing","Worn panels, change of seat and dormant lighting.",{
      park:100,power:0,canopy:62,instruments:0,span:106,chord:92,beam:4.36,slide:46,grips:406,displays:false,
      stance:1.62,ribs:9,spokes:5,band:0x967247,wear:88,polish:18,tips:false,detailSeed:2962,
    }),
  ],
  geometryQuality:true,build,buildGeometry:build,
} satisfies GalleryBuilder;
