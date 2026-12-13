import type { HandProp } from "./identity";
import type { Model } from "./model";
import { beacon } from "./beacon-stand";
import { seat } from "./observation-seat";
import { table } from "./tactical-table";
import { wing } from "./wing-console";
/** All of these operations can be built or installed outside their room. */
export const models: Readonly<Record<HandProp, Model>> = {
  "beacon-stand": beacon,
  "observation-seat": seat,
  "tactical-table": table,
  "wing-console": wing,
};
