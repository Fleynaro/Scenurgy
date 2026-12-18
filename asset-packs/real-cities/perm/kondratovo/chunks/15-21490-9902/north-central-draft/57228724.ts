import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"57228724","parts":[{"id":"105870748","h":6,"polys":[{"rings":[[[10285,18036],[11622,17941],[11495,16255],[12955,16160],[13019,17048],[14320,16953],[14383,16953],[14130,12891],[12733,12986],[12892,15430],[11463,15525],[11273,12764],[9936,12827]]],"roof":[0,1,2,3,4,5,9,6,7,7,8,9,10,11,12,10,0,2,9,5,6,0,10,12,5,9,3,3,10,2,10,3,9]}]},{"id":"1580613564","h":3,"polys":[{"rings":[[[13050,17782],[14383,17687],[14320,16953],[13019,17048]]],"roof":[3,1,2,1,3,0]}]},{"id":"6982843080","h":3,"polys":[{"rings":[[[13400,12922],[14066,12891],[14003,12161],[13368,12192]]],"roof":[0,1,2,2,3,0]}]}]} as const;
export const profile={"type":"urban-gov","number":"5Б","wall":"stone","cap":"roof","description":"Общий наружный объём по трём архивным частям, без сведений о территории и служебном устройстве."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
