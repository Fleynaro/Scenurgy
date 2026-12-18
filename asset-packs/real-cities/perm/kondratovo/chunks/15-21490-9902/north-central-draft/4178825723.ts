import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"4178825723","parts":[{"id":"4178825723","h":3,"polys":[{"rings":[[[-1844,11875],[-2701,11970],[-2669,12541],[-1812,12446]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"panelConcrete","description":"Низкая постройка. Облицовка скрыта деревьями на двух соседних ракурсах."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
