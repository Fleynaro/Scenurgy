import type {Survey} from "../../../../../construction/observed-model";
import {observedCard} from "../../../../../construction/observed-model";
import {surveyHome} from "../yablokova-housing-strip/survey-home";
import source from "./source.json";
import {artemyevskayaClinic} from "../artemyevskaya-clinic";
import {schoolObservedGate} from "../school-observed-gate";

/** The urban-public cartographic class is not an observed business,
 * opening, household or service. Keep the neutral fixed source geometry. */
const shell=surveyHome(source);
export const artemyevskayaPublicSource=source;
export const artemyevskayaPublicCellBounds={ [shell.cell]:shell.bounds,[artemyevskayaClinic.cell]:artemyevskayaClinic.bounds,[schoolObservedGate.cell]:schoolObservedGate.bounds };
const base=observedCard("perm-kondratovo-artemyevskaya-public-4555975471","Кондратово, общественное строение у Артемьевской",
 "Пермь / Кондратово / Артемьевская","Исходный шестиметровый объём MapToGame. Назначение, входы и фасады не уточнялись.",lod=>shell.card.build({lod}));
export const artemyevskayaPublicShell={...shell,card:base};
export function drawArtemyevskayaPublicShell(s:Survey,cell?:string,base=false){const clinic=artemyevskayaClinic.place(s,cell,base),gate=schoolObservedGate.place(s,cell,base);
 return (base?shell.placeBase(s,cell):shell.place(s,cell))??clinic??gate; }
