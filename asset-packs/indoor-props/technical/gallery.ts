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
import buildBenchVise from "../workshop/bench-vise";
import buildHammer from "../workshop/hammer";
import buildHandDrill from "../workshop/hand-drill";
import buildPaintbrush from "../workshop/paintbrush";
import buildPliers from "../workshop/pliers";
import buildScrewdriver from "../workshop/screwdriver";
import buildSpiritLevel from "../workshop/spirit-level";
import buildTapeMeasure from "../workshop/tape-measure";
import buildToolCase from "../workshop/tool-case";
import buildWrench from "../workshop/wrench";
import buildDeskLamp from "../lighting/desk-lamp";
import buildLantern from "../lighting/lantern";
import buildLightBulb from "../lighting/light-bulb";
import buildOilLamp from "../lighting/oil-lamp";
import buildPendantLight from "../lighting/pendant-light";
import buildWallSconce from "../lighting/wall-sconce";
import buildAbacus from "../office/abacus";
import buildCalculator from "../office/calculator";
import buildInkwell from "../office/inkwell";
import buildNotebook from "../office/notebook";
import buildPen from "../office/pen";
import buildPencil from "../office/pencil";
import buildRuler from "../office/ruler";
import buildScissors from "../office/scissors";
import buildStapler from "../office/stapler";
import buildTypewriter from "../office/typewriter";
import buildBlender from "../appliances/blender";
import buildCoffeeMaker from "../appliances/coffee-maker";
import buildCooker from "../appliances/cooker";
import buildHairDryer from "../appliances/hair-dryer";
import buildIron from "../appliances/iron";
import buildMicrowave from "../appliances/microwave";
import buildRefrigerator from "../appliances/refrigerator";
import buildRotaryPhone from "../appliances/rotary-phone";
import buildSewingMachine from "../appliances/sewing-machine";
import buildTableFan from "../appliances/table-fan";
import buildToaster from "../appliances/toaster";
import buildWashingMachine from "../appliances/washing-machine";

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
  buildBenchVise,
  buildHammer,
  buildHandDrill,
  buildPaintbrush,
  buildPliers,
  buildScrewdriver,
  buildSpiritLevel,
  buildTapeMeasure,
  buildToolCase,
  buildWrench,
  buildDeskLamp,
  buildLantern,
  buildLightBulb,
  buildOilLamp,
  buildPendantLight,
  buildWallSconce,
  buildAbacus,
  buildCalculator,
  buildInkwell,
  buildNotebook,
  buildPen,
  buildPencil,
  buildRuler,
  buildScissors,
  buildStapler,
  buildTypewriter,
  buildBlender,
  buildCoffeeMaker,
  buildCooker,
  buildHairDryer,
  buildIron,
  buildMicrowave,
  buildRefrigerator,
  buildRotaryPhone,
  buildSewingMachine,
  buildTableFan,
  buildToaster,
  buildWashingMachine,
] as const;
export default articles satisfies readonly GalleryBuilder[];
