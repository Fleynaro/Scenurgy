import source from "./g5180850766.source.json";
import {roughOwner,type RoughFootprint} from "../../../construction/rough-owner";

/** Envelope and ridge limit come from the archive; paint is only a local
 * first-pass palette. Avoid inferred windows or entrances in obscured views. */
export const owner=roughOwner(source as unknown as RoughFootprint,{
 type:"urban-leisure",wall:"shutterBuff",cap:"brownSlateRoof",suppressBays:true,
 description:"Начальный внешний объём по MapToGame. Геометрия и высота — исходные; отделка предварительная.",
},source.sourceTile);
