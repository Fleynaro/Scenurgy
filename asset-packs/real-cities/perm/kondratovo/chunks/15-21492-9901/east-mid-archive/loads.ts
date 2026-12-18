import type {Place} from "../../../stream/owners.generated";

/** Independent address imports for the one district and its game-cell stream. */
export const eastMidArchiveLoads:Record<string,()=>Promise<Place>>={
 "4292480328":()=>import("./g4292480328").then(m=>m.owner.place),
 "4556209861":()=>import("./g4556209861").then(m=>m.owner.place),
 "4595906213":()=>import("./g4595906213").then(m=>m.owner.place),
 "4622388623":()=>import("./g4622388623").then(m=>m.owner.place),
 "4622394713":()=>import("./g4622394713").then(m=>m.owner.place),
 "6166030229":()=>import("./g6166030229").then(m=>m.owner.place),
 "6981279280":()=>import("./g6981279280").then(m=>m.owner.place),
 "6984818400":()=>import("./g6984818400").then(m=>m.owner.place),
};
