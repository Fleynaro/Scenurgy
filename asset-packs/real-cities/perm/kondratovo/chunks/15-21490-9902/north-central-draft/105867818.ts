import {photoSevenA} from "./photo-seven-a";

/** This building owns its immutable source envelope. Changing a neighbouring facade cannot alter it. */
export const source={"id":"105867818","parts":[{"id":"105867818","h":6,"polys":[{"rings":[[[19910,17941],[19974,17529],[20227,17561],[20291,17148],[20037,17116],[20196,16001],[18859,15811],[18605,17751],[18732,17751],[18700,18132],[19652,18259],[19720,17910]]],"roof":[4,2,3,4,5,6,6,7,8,11,9,10,11,0,1,2,4,1,4,6,8,9,11,8,8,1,4,1,8,11]}]}]} as const;
export const profile={"type":"urban-religion-worship","number":"7А","wall":"chalk","cap":"fadedZincRoof","publicFace":{"outward":[0.142,-0.99],"wall":"chalk","source":"public street 2023 • 1408430060_648984091_23_1691911054"},"description":"Белый храм с тремя открытыми арками северной колокольни, золотистой главкой и меньшей зелёной главкой. Контур архивный, высоты панорамной версии оценочные; в архивном режиме исходные 6 м."} as const;
export const owner=photoSevenA(source,profile);
