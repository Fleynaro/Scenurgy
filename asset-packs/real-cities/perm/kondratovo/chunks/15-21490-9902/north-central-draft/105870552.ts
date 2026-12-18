import {roughOwner} from "../../../construction/rough-owner";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"105870552","parts":[{"id":"105870552","h":15,"polys":[{"rings":[[[19878,23718],[20069,22607],[11590,21210],[11431,22321]]],"roof":[3,1,2,1,3,0]}]}]} as const;
export const profile={"type":"urban-residential","number":"7","wall":"chalk","cap":"roof","publicFace":{"outward":[0.163,-0.987],"wall":"chalk","source":"public street 2023 • 1408425944_648975310_23_1691908630 / 1408425372_648975389_23_1691908631"},"description":"Светлая пятиэтажка: с тротуара видны выступающие округлые остеклённые секции. Исходные контур и высота сохранены, скрытые фасады не подтверждены."} as const;
export const owner=roughOwner(source,profile,"15/21490/9902");
