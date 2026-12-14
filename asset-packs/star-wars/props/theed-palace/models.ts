import { chair } from "./high-back-chair";
import { desk } from "./council-desk";
import { statue } from "./statue";
import { sconce } from "./sconce";
import { throne } from "./throne";
import { urn } from "./urn";
import type { Model } from "./model";
import type { PalaceProp } from "./identity";

/** Stable, independent card entry points. An interior can request one or
 * none of these assets without importing another room's policy or layout. */
export const models: Readonly<Record<PalaceProp, Model>> = {
  throne,
  "high-back-chair": chair,
  "council-desk": desk,
  urn,
  statue,
  sconce,
};
