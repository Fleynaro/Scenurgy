import source from "./g5180856376.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-leisure",wall:"shutterBuff",cap:"brownSlateRoof",suppressBays:true,

 description:"Source volume only.",
},source.sourceTile);
