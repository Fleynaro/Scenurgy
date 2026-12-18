import type {Place} from "../../../stream/owners.generated";

/** Independent address imports for the one district and its game-cell stream. */
export const eastMidSupplementLoads:Record<string,()=>Promise<Place>>={
 "5170196486":()=>import("./g5170196486").then(m=>m.owner.place),
 "6793837554":()=>import("./g6793837554").then(m=>m.owner.place),
 "6799066504":()=>import("./g6799066504").then(m=>m.owner.place),
 "6799068504":()=>import("./g6799068504").then(m=>m.owner.place),
 "6986103190":()=>import("./g6986103190").then(m=>m.owner.place),
 "7075335830":()=>import("./g7075335830").then(m=>m.owner.place),
};
