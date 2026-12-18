import {photoStreetSheet} from "./photo-street-sheet";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"3904506790","parts":[{"id":"3904506790","h":3,"polys":[{"rings":[[[-1685,10827],[-1748,9970],[-2320,10002],[-2256,10859]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"warmBrick","cap":"weatheredGreenRoof","description":"Публичный уличный ракурс: низкая зелёная фальцевая крыша. Тыльная часть и планировка не домоделированы."} as const;
export const owner=photoStreetSheet(source,profile,{"key":"nc390s","eave":2.65,"ridge":3.38,"lip":0.35,"stations":["1408410017_648986932_23_1759223872","1408411640_648989672_23_1691910472"]});
