import type { FlightDrawing } from "../../shared/flight-contract";
import { pilot } from "../../shared/flight-contract";
import baseline from "../lambda/flight";
import { recipe,title } from "./contract";
import { anchors } from "./rig";

/** Keep the same handling for matched comparisons. Surface names and the seat
 * are from the adapted drawing; never sample the legacy builder's dimensions. */
const drawing:FlightDrawing={
  frame:"lambda",
  profile:{...baseline.profile,id:"lambda-remake",name:title},
  load:async()=>(await import("./gallery")).remakeGallery,
  cabin:{
    cushion:"pilot",floor:{part:"port.catwalk",edge:"max"},
    async locate(input){return pilot(anchors(recipe(input).p));},
  },
};
export default drawing;
