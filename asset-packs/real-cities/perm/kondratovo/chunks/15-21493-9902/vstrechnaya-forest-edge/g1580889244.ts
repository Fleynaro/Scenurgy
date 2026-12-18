import source from "./g1580889244.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-public",wall:"pale",cap:"fadedZincRoof",suppressBays:true,

 description:"Source volume only.",
},source.sourceTile);
