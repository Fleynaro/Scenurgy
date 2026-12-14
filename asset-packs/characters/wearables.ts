import { defineWearable, type WearableProvider } from "@scenurgy/asset-sdk";
import { Headwear } from "./equipment/headwear/builder";
import { Underlayer } from "./equipment/underlayers/builder";

/** Independently discoverable items. A request can omit, replace or edit
 * either underlayer without changing the body or the other selections. */
export default [
  defineWearable(new Underlayer(true), ["humanoid"]),
  defineWearable(new Underlayer(false), ["humanoid"]),
  defineWearable(new Headwear(), ["humanoid"]),
] satisfies readonly WearableProvider[];
