import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"1580456504","parts":[{"id":"1580456504","h":null,"polys":[{"rings":[[[-193,25876],[219,25209],[-130,24987],[-3,24733],[-987,24162],[-1526,25114]]],"roof":[0,1,2,2,3,4,2,5,0,5,2,4]}]}]} as const;
export const profile={"type":"urban-residential","number":"1А","description":"Контур без архивной высоты. Два ближайших уличных ракурса закрыты деревьями: объём не выдуман."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
