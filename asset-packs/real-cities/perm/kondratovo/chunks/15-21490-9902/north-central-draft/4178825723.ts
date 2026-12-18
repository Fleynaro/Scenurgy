import {photoStreetSheet} from "./photo-street-sheet";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"4178825723","parts":[{"id":"4178825723","h":3,"polys":[{"rings":[[[-1844,11875],[-2701,11970],[-2669,12541],[-1812,12446]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"warmBand","cap":"weatheredGreenRoof","description":"Публичный уличный ракурс: низкая зелёная фальцевая крыша. Тыльная часть и планировка не домоделированы."} as const;
export const owner=photoStreetSheet(source,profile,{"key":"nc417s","eave":2.62,"ridge":3.31,"lip":0.27,"stations":["1408410214_648983698_23_1759223867","1408410399_648980599_23_1759223863"]});
