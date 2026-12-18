import {photoOneA} from "./photo-one-a";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"1580456504","parts":[{"id":"1580456504","h":null,"polys":[{"rings":[[[-193,25876],[219,25209],[-130,24987],[-3,24733],[-987,24162],[-1526,25114]]],"roof":[0,1,2,2,3,4,2,5,0,5,2,4]}]}]} as const;
export const profile={"type":"urban-residential","number":"1А","wall":"rust","cap":"brownSlateRoof","description":"Красный кирпичный дом с тёмной скатной крышей. В двух дальних панорамах видны фронтон и труба; высота оценочная. В архивном режиме остаётся только исходный контур."} as const;
export const owner=photoOneA(source,profile);
