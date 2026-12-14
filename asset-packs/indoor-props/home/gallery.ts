import kettle from "../kitchen/kettle";
import saucepan from "../kitchen/saucepan";
import fryingPan from "../kitchen/frying-pan";
import stockpot from "../kitchen/stockpot";
import colander from "../kitchen/colander";
import cuttingBoard from "../kitchen/cutting-board";
import rollingPin from "../kitchen/rolling-pin";
import whisk from "../kitchen/whisk";
import ladle from "../kitchen/ladle";
import grater from "../kitchen/grater";
import dinnerPlate from "../tableware/dinner-plate";
import bowl from "../tableware/bowl";
import teacup from "../tableware/teacup";
import saucer from "../tableware/saucer";
import tankard from "../tableware/tankard";
import wineglass from "../tableware/wineglass";
import pitcher from "../tableware/pitcher";
import teapot from "../tableware/teapot";
import fork from "../tableware/fork";
import spoon from "../tableware/spoon";
import butterSpreader from "../tableware/butter-spreader";
import saltShaker from "../tableware/salt-shaker";
import broom from "../housekeeping/broom";
import dustpan from "../housekeeping/dustpan";
import bucket from "../housekeeping/bucket";
import mop from "../housekeeping/mop";
import laundryBasket from "../housekeeping/laundry-basket";
import scrubBrush from "../housekeeping/scrub-brush";
import washboard from "../housekeeping/washboard";
import clothesHanger from "../housekeeping/clothes-hanger";
import soapDish from "../bath/soap-dish";
import soapDispenser from "../bath/soap-dispenser";
import toothbrush from "../bath/toothbrush";
import toothpasteTube from "../bath/toothpaste-tube";
import towelRail from "../bath/towel-rail";
import bathSponge from "../bath/bath-sponge";
import pottedPlant from "../decor/potted-plant";
import vase from "../decor/vase";
import candlestick from "../decor/candlestick";
import pictureFrame from "../decor/picture-frame";
import wallMirror from "../decor/wall-mirror";
import hourglass from "../decor/hourglass";
import tabletopChest from "../decor/tabletop-chest";
import incenseHolder from "../decor/incense-holder";
import throwPillow from "../soft-goods/throw-pillow";
import rolledTowel from "../soft-goods/rolled-towel";
import rug from "../soft-goods/rug";
import curtain from "../soft-goods/curtain";
import foldedBlanket from "../soft-goods/folded-blanket";
import placemat from "../soft-goods/placemat";
import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
import type { Level } from "./forge";
import { construct } from "./construct";
const catalogue = [
  kettle,
  saucepan,
  fryingPan,
  stockpot,
  colander,
  cuttingBoard,
  rollingPin,
  whisk,
  ladle,
  grater,
  dinnerPlate,
  bowl,
  teacup,
  saucer,
  tankard,
  wineglass,
  pitcher,
  teapot,
  fork,
  spoon,
  butterSpreader,
  saltShaker,
  broom,
  dustpan,
  bucket,
  mop,
  laundryBasket,
  scrubBrush,
  washboard,
  clothesHanger,
  soapDish,
  soapDispenser,
  toothbrush,
  toothpasteTube,
  towelRail,
  bathSponge,
  pottedPlant,
  vase,
  candlestick,
  pictureFrame,
  wallMirror,
  hourglass,
  tabletopChest,
  incenseHolder,
  throwPillow,
  rolledTowel,
  rug,
  curtain,
  foldedBlanket,
  placemat,
] as const satisfies readonly GalleryBuilder[];
export default catalogue;
const byId = new Map(catalogue.map((item) => [item.id, item]));
function get(id: string) {
  const item = byId.get(id);
  if (!item) throw Error("Unrecognised homeware: " + id);
  return item;
}
/** Prepared bounds and addresses for an editor or an independently admitted host. */
export function prepareHomeware(id: string, values: GalleryValues) {
  return construct(get(id), values);
}
/** Only tessellate the requested level; no previews, other LODs or saved-state writes. */
export function buildHomeware(id: string, values: GalleryValues, level: Level) {
  return get(id).render(values, level);
}

export { buildSeatedKettle } from "../kitchen/kettle";
