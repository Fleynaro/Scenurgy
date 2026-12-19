import { pilot, type FlightDrawing } from "../../shared/flight-contract";
import { nimbusName } from "./identity";

/** Pure game coefficients. The cosmetic flash survey is bound to the
 * four actual fixed caps and the pilot uses the physical cushion. */
const drawing:FlightDrawing={
  frame:"nimbus",
  flashes:()=>[{id:"paired",label:"Paired lights",parts:["port.pinT.tip","port.pinB.tip","starboard.pinT.tip","starboard.pinB.tip"]}],
  profile:{
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"bottom", outlets:["bottom.light"] },{ id:"top", outlets:["top.light"] }],
    id:"alpha3-vwing",name:nimbusName,cockpit:true,thrust:92,speedLimit:312,turnRate:2.02,mass:1.86,
    emission:{rgb:0xff4042,shape:"streak",period:.16,duration:.14}},
  load:async()=> (await import("./index")).nimbusGallery,
  cabin:{
    cushion:"pilot.pad",floor:{part:"tub",edge:"max"},front:{part:"port.pedal",edge:"min"},
    async locate(values){
      const {nimbusAnchors}=await import("./index");
      return pilot(nimbusAnchors(values));
    },
  },
};
export default drawing;
