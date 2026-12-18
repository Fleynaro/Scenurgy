import source from "./g4754490913.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-residential",wall:"honey",cap:"weatheredAnthraciteRoof",suppressBays:true,

 description:"Measured original envelope. Materials outside confirmed public views are provisional; no inferred openings.",
},source.sourceTile);
