import source from "./g4414369090.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** The shell is archive-exact; muted cladding is a working visual prior.
 * These anonymous archive structures do not get invented door/window rows. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-structure",wall:"pale",cap:"weatheredAnthraciteRoof",suppressBays:true,
 description:"Первая проходка по архивному объёму. Цвета условные, форма и высота — из MapToGame; проёмы не утверждаются.",
},source.sourceTile);
