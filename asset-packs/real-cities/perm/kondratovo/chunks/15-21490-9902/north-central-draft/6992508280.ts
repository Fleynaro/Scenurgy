import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"6992508280","parts":[{"id":"6992508280","h":6,"polys":[{"rings":[[[16701,14224],[16669,14509],[17399,14541],[17399,14256]]],"roof":[0,1,2,2,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"panelConcrete","description":"Нейтральный архивный корпус; наружная отделка с улицы не установлена."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
