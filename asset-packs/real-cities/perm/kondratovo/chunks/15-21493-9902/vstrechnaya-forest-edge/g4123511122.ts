import source from "./g4123511122.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"shopCharcoal",cap:"fadedZincRoof",suppressBays:true,

 description:"Approximate material, exact source geometry; dense foreground and overlap leave the individual face uncertain.",
},source.sourceTile);
