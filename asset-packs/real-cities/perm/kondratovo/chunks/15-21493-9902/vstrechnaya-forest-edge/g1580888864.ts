import source from "./g1580888864.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Independent placeable owner; the outline and height are measured. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"chalk",cap:"fadedZincRoof",suppressBays:true,
 baseFacade:{wall:"chalk",roof:"fadedZincRoof",floors:1,basis:"Light rectangular volume and low gray roof visible in two ground panoramas. Signage and unseen walls not reconstructed."},
 description:"Light rectangular volume and low gray roof visible in two ground panoramas. Signage and unseen walls not reconstructed.",
},source.sourceTile);
