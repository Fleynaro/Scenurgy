import type { FlightDrawing } from "../../shared/flight-contract";

/** SpaceSim reads only decorative light endpoints, not physical parts or
 * aiming data. The ventral scenery has no simulator action. Values below
 * are playful response and palette settings, not reference specifications. */
const drawing: FlightDrawing = {
  frame: "hmp",
  exhaust: () => "row",
  flashes: () => [
    {id:"chin",label:"Chin light",parts:["chin.lamp0.tip"]},
    {id:"cheeks",label:"Twin cheek lights",sloped:true,parts:[
      "port.twin.lamp0.tip","port.twin.lamp1.tip","starboard.twin.lamp0.tip","starboard.twin.lamp1.tip",
    ]},
    {id:"outer",label:"Outrigger lights",parts:["port.outer.lamp0.tip","starboard.outer.lamp0.tip"]},
  ],
  profile:{
    id:"hmp-droid-gunship", name:"HMP droid gunship", cockpit:false,
    reason:"The autonomous droid has a solid sensor head, not a cabin or crew station.",
    thrust:73,speedLimit:217,turnRate:1.42,mass:6,
    emission:{rgb:0xff4539,shape:"streak",period:0.24,duration:0.22},
  },
  load:async()=>(await import("./index")).hmpGallery,
};
export default drawing;
