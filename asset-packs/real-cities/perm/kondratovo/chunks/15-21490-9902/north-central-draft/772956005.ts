import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"772956005","parts":[{"id":"772956005","h":6,"polys":[{"rings":[[[16415,16446],[16351,14255],[14923,14287],[14955,16477]]],"roof":[0,1,2,2,3,0]}]}]} as const;
export const profile={"type":"urban-religion-worship","number":"7А/1","wall":"pale","description":"Сохранён исходный контур; фон и соседние корпуса не приняты за подтверждённые фасады."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
