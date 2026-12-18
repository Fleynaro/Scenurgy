import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"1580616074","parts":[{"id":"1580616074","h":3,"polys":[{"rings":[[[19208,9114],[18669,9145],[18669,9685],[19208,9653]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"panelConcrete","description":"Нейтральный архивный внешний контур. Ближние виды не дают уверенно различить отделку."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
