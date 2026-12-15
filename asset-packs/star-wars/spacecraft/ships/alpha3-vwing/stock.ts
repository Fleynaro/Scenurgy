import type { Airframe } from "../../shared/fracture/stock";
import { paint } from "./identity";

/** Explicit support only for the small depth-biased enamel patches. The
 * remaining load path is physical metal, not a semantic-prefix heuristic. */
const sides=["port","starboard"];
const pair=(...ends:string[])=>sides.flatMap(side=>ends.map(end=>side+"."+end));
const laminates=new Map<string,string>();
for(const side of sides){
  laminates.set(side+".dash",side+".cheek");
  laminates.set(side+".stripe","nose");
  laminates.set(side+".skirt","nose");
  laminates.set(side+".disc",side+".cheek");
  laminates.set(side+".crest",side+".disc");
  laminates.set(side+".spine.inset",side+".spine");
  for(const end of ["lower","upper"]){
    const panel=side+"."+end;
    for(const tag of ["inside","outer","corner","arrow"])laminates.set(panel+"."+tag,panel);
  }
}
/** The chamber, liner and aft wells are air. Only closed external
 * masses supply a continuous section; optical parts remain breakaway. */
export const nimbusStock:Airframe={
  roots:["keel"],composite:true,laminates,
  machinery:{kind:"bundles",pitch:.004},
  solid:["keel","nose","tail","top","bottom",...pair("cheek","hub","spine","upper","lower")],
  drives:["top","bottom"],
  members:["tub","bulkhead","fore.leg",...pair("spar","upper.rack","lower.rack","spine.arm","spine.axis","hub.shaft","aft.leg")],
  glass:[paint("glass")],optics:[paint("cyan"),paint("amber"),paint("glow")],padding:[paint("fabric")],
  courses:new Map([["nose",{kind:"honeycomb",color:[.25,.23,.216]}],["tail",{kind:"machinery",color:[.22,.20,.181]}]]),
};
