import source from "./g105870067.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-residential",wall:"baseGray",cap:"weatheredAnthraciteRoof",inferBays:true,
 publicFace:{outward:[-.07,.99],wall:"warmBand",source:"Ochre-toned facade and light glazing in the public view; the window rhythm remains schematic."},
 description:"Exact 27m source massing. Economy facade only, approximate bay pattern, no inferred dwelling entrance.",
},source.sourceTile);
