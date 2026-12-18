import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"1962756978","parts":[{"id":"1962756978","h":6,"polys":[{"rings":[[[-3811,23400],[-2193,23971],[-1875,23083],[-3494,22511]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-leisure","number":"2","wall":"panelConcrete","cap":"fadedZincRoof","description":"Два уличных вида показывают длинную двускатную серую кровлю. Нижние стены скрыты; их отделка предварительная."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
