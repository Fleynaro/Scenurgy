import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"4346227766","parts":[{"id":"4346227766","h":3,"polys":[{"rings":[[[727,25305],[1303,24321],[791,24067],[251,25019]]],"roof":[0,1,2,2,3,0]}]}]} as const;
export const profile={"type":"urban-structure","wall":"panelConcrete","description":"Частично скрытая постройка, без утверждений о воротах или количестве секций."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
