import source from "./g1594679186.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-residential",wall:"panelConcrete",cap:"weatheredAnthraciteRoof",inferBays:true,
 publicFace:{outward:[.99,.14],wall:"civicApricot",source:"The orange tint is observed; the repetitive bay count and all hidden walls remain schematic."},
 description:"Measured 27m panel building, economy base only, no guessed access.",
},source.sourceTile);
