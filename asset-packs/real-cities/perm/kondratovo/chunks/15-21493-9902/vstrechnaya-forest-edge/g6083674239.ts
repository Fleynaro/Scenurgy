import source from "./g6083674239.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"shopCharcoal",cap:"fadedZincRoof",suppressBays:true,
 baseFacade:{wall:"shopCharcoal",roof:"fadedZincRoof",floors:1,basis:"Dark painted shed volume from one west-facing and one east-facing local frame; no added access."},
 description:"Dark painted shed volume from one west-facing and one east-facing local frame; no added access.",
},source.sourceTile);
