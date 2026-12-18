import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"1580616954","parts":[{"id":"1580616954","h":3,"polys":[{"rings":[[[17272,16223],[18287,16287],[18319,15493],[17335,15430]]],"roof":[0,1,2,2,3,0]}]}]} as const;
export const profile={"type":"urban-religion-worship","wall":"pale","description":"Отдельный исходный корпус. В соседних ракурсах видны разные здания; конкретный фасад не приписан этому объекту."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
