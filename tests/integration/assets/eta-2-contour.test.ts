import { expect, it } from "vitest";
import { eta2FlightGallery as eta2Gallery, eta2Anakin } from "@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter";
import { first, interval } from "./live-geometry";

it("renders larger shoulders, a narrowed forward waist and an open fork without moving a rotating hinge off the rim", async()=>{
  for(const lid of [0,68]){
    const model=await eta2Gallery.build({...eta2Anakin,length:5.47,astromech:false,canopy:lid,upperFoils:81,lowerFoils:57,lod:"mid"});
    expect(interval(model,"starboard",[],0)[1]).toBeCloseTo(2.232,2);
    expect(first(model,[],1,0.92,2.03)).toBeUndefined();
    expect(first(model,[],1,0.72,2.03)).toMatch(/^starboard/);
    expect(first(model,[],1,0,2.2)).toBeUndefined();
    // Inside the starboard tine, this should remain real underlying skin at either canopy pose.
    expect(first(model,[],1,0.43,1.79)).toMatch(/^starboard/);
    const hinge=model.mechanisms?.controls.find(c=>c.id==="upper-radiators");
    expect(hinge?.outputs.some(o=>o.part==="starboard.upper" && o.kind==="hinge" && Math.abs(o.pivot[0]-2.232)<0.00001)).toBe(true);
  }
});
