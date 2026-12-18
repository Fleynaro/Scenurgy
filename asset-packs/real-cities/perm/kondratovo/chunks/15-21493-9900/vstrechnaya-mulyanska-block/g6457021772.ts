import source from "./g6457021772.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"baseGray",cap:"weatheredGreenRoof",suppressBays:true,

 description:"Measured original envelope. Materials outside confirmed public views are provisional; no inferred openings.",
},source.sourceTile);
