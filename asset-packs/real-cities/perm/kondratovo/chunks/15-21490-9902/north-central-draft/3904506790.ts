import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"3904506790","parts":[{"id":"3904506790","h":3,"polys":[{"rings":[[[-1685,10827],[-1748,9970],[-2320,10002],[-2256,10859]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"pale","description":"Малый исходный объём. С улицы видна лишь часть постройки за зеленью, отделка не подтверждена."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
