import source from "./g6981350640.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** The bounding shell is archival, muted finish is provisional. No guessed
 * use, openings, signage, entry barriers or detailed interior. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"seamConcrete",cap:"roof",suppressBays:true,
 description:"Первая проходка по существующему контуру и высоте MapToGame. Материал схематичен, проёмы не утверждаются.",
},source.sourceTile);
