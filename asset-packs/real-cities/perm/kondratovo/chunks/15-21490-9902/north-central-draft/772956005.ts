import {photoSevenAOne} from "./photo-seven-a-one";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"772956005","parts":[{"id":"772956005","h":6,"polys":[{"rings":[[[16415,16446],[16351,14255],[14923,14287],[14955,16477]]],"roof":[0,1,2,2,3,0]}]}]} as const;
export const profile={"type":"urban-religion-worship","number":"7А/1","wall":"pale","description":"A separate, photographed two-storey white building at 7A/1; its hipped roof and public window runs are not assigned to its taller neighbour."} as const;
export const owner=photoSevenAOne(source,{...profile,wall:"chalk",cap:"chalk"});
