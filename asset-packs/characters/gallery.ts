import { stagedGallery, type GalleryBuilder, type GalleryField, type GalleryPreset } from "@scenurgy/asset-sdk";
import { defaults, fields, speciesPalette, parameters, profiles, speciesIds, type Human } from "./human/parameters";
import { withHeadControl } from "@scenurgy/characters-deprecated-pack/appearance";

/** All presets are editable parameter combinations, never cooked meshes.
 * Every initial outfit is composed from the installed CC0 proxy providers. */
const controls: readonly GalleryField[] = [
  {
    key:"lod", label:"Geometry detail",group:"Representation",kind:"select",
    options:[{value:"near",label:"Near"},{value:"mid",label:"Mid"},{value:"far",label:"Far"}],
  },
  ...fields,
];

/** @param name - Human-readable caption. @param description - Comparison goal.
 * @param patch - Sparse authoring pins on the same schema as saved presets. */
function example(name:string,description:string,patch:Partial<Human>):GalleryPreset {
  return {name,description,values:{lod:"near",...defaults,...patch}};
}
const people: GalleryPreset[]=[
  example("Adrien","Balanced adult frame and cropped hair.",{femininity:0.02,hair:"crop",}),
  example("Mira","Fine chin and a high ponytail.",{femininity:1,height:1.65,hair:"ponytail",jawWidth:0.35,cheeks:0.66,}),
  example("Leon","Slender shoulders, little muscle definition.",{height:1.83,femininity:0.05,muscle:0.06,fat:0.06,shoulderWidth:0.34,}),
  example("Pavel","Heavier waist and softer arms.",{femininity:0.05,fat:0.99,muscle:0.1,waistWidth:0.66,hair:"buzz",}),
  example("Asha","Strong adult frame and short curls.",{femininity:0.94,height:1.79,fat:0.19,muscle:0.94,hair:"curly",skinColor:0x824b32,african:0.94,asian:0.06,caucasian:0}),
  example("Iris","Rounded silhouette and pronounced cheeks.",{femininity:1,height:1.59,fat:0.88,muscle:0.24,cheeks:0.75,hair:"bob",}),
  example("Emil","Broad chest, defined arms and short hair.",{femininity:0.01,height:1.87,muscle:1,fat:0.22,hair:"buzz",}),
  example("Yun","Long fringe and a narrow jaw.",{femininity:0.95,height:1.67,asian:1,african:0,caucasian:0.12,hair:"fringe",hairColor:0x201e21,}),
  example("Dorian","Older adult with a fuller chin.",{maturity:0.94,femininity:0.1,hairColor:0xb0aba1,browColor:0x847d72,hair:"swept",chinWidth:0.69,}),
  example("Kaia","Compact, lean frame.",{femininity:1,height:1.53,fat:0.1,muscle:0.14,hair:"bun",}),
  example("Noah","Athletic build and balanced weight.",{femininity:0.12,muscle:0.81,fat:0.45,shoulderWidth:0.56,skinColor:0x774730,hair:"crop",}),
  example("Hazel","Soft, mature silhouette and wavy hair.",{femininity:0.99,muscle:0.28,fat:0.63,maturity:0.71,hair:"waves",hairColor:0x774431,}),
  example("Rider","Balanced frame with faded sides.",{femininity:0.52,hair:"fade"}),
  example("Courier","Undercut with longer swept crown.",{hair:"undercut",}),
  example("Slate","Angular brow and strong jaw.",{jawWidth:0.74,browHeight:0.38}),
];
const hybrids=speciesIds.map(id=>example(profiles[id].label,profiles[id].description,{[id]:1}));

/** @param kind - Semantic recipe type; both editions use the same skin path. */
function card(kind:"human"|"species"):GalleryBuilder {
  return {
    id:kind, name:kind==="human"?"Human · Ara":"Humanoid blends · Ara",
    category:"Characters",rigged:true,heavy:true,featured:true,
    tags:["Ara","Human","Humanoid","Character","Species","Персонаж","Человек","Расы"],
    description:"Native parametric Ara adult mesh. Mix body, face, proportions and humanoid features, then fit a modular outfit.",
    fields:controls,presets:kind==="human"?people:hybrids,
    equipDefaultsOnOpen:true,equipmentWearableTag:"ara-original",
    equipmentDefaults:["wardrobe.ara-male-casual01-shirt","wardrobe.ara-male-casual01-jeans","wardrobe.ara-shoes01"],
    retainEquipmentBody:true,
    async equipmentBody(values){return (await import("./equipment")).buildEquipmentBody(kind,values);},
    async build(values){
      const {lod,...input}=values;
      const level=["near","mid","far"].indexOf(String(lod));
      if(level<0)throw Error("Unknown Ara geometry level");
      const p=parameters(input);
      const [{buildGalleryProvider},{linkHuman, linkSpecies,charactersManifest}]=await Promise.all([
        import("@scenurgy/asset-sdk/gallery-provider"),import("./index")
      ]);
      const model=withHeadControl(await buildGalleryProvider(charactersManifest,kind==="human"?linkHuman:linkSpecies,p,level,1,speciesPalette(p,level),undefined,"assembly"));
      return model;
    }
  };
}
export default stagedGallery([card("human"),card("species")],{profile:"deck",floor:"matte"});
