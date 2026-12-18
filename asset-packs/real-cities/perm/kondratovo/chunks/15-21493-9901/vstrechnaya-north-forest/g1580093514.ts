import source from "./g1580093514.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** The public-facing white metal reads in one opening in the canopy. No window
 * grid or secondary access is inferred through the trees. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"panelConcrete",cap:"fadedZincRoof",suppressBays:true,
 publicFace:{outward:[.93,-.33],wall:"blankDrum",source:"One clearly visible street view; rest of the envelope remains provisional."},
 description:"Measured six-metre outline: partial light-clad frontage, no inferred doors.",
},source.sourceTile);
