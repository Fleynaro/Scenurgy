import source from "./g3435836765.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"pale",cap:"fadedZincRoof",suppressBays:true,

 description:"Source volume only.",
},source.sourceTile);
