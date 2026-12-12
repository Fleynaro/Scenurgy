import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import buildCamera from "../electronics/camera";
import buildComputer from "../electronics/computer";
import buildHeadphones from "../electronics/headphones";
import buildIntegratedCircuit from "../electronics/integrated-circuit";
import buildKeyboard from "../electronics/keyboard";
import buildLaptop from "../electronics/laptop";
import buildLoudspeaker from "../electronics/loudspeaker";
import buildMonitor from "../electronics/monitor";
import buildMouse from "../electronics/mouse";
import buildRadio from "../electronics/radio";
import buildSmartphone from "../electronics/smartphone";
import buildWire from "../electronics/wire";

/** Category entries are independent factories, not aliases of one selected model. */
export const articles = [
  buildCamera,
  buildComputer,
  buildHeadphones,
  buildIntegratedCircuit,
  buildKeyboard,
  buildLaptop,
  buildLoudspeaker,
  buildMonitor,
  buildMouse,
  buildRadio,
  buildSmartphone,
  buildWire,
] as const;
export default articles satisfies readonly GalleryBuilder[];
