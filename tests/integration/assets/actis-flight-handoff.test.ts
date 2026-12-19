import {expect,it} from "vitest";
import {flightCard,buildFlight} from "../../../asset-packs/star-wars/spacecraft/flight";
import {admitGalleryHandoff} from "../../../apps/client/gallery/catalog";
import cards from "@scenurgy/star-wars-pack/gallery";
it("a complete Models Actis recipe crosses to flight but malformed or partial recipes do not",async()=>{
 const id="eta-2-jedi-starfighter", source=cards.find(c=>c.id===id)!, target=(await flightCard(id))!;
 const recipe={...source.presets[0]!.values,detailedCockpit:true};
 const accepted=admitGalleryHandoff(target,recipe);
 expect(accepted.detailedCockpit).toBe(true);expect(accepted.destructible).toBe(false);
 const flight=await buildFlight(id,{values:accepted,geometry:"high"});
 expect(flight.pilot).toBeTruthy();expect(flight.model.meshes.some(s=>s.part==="actis.live.screen.radar")).toBe(true);
 expect(()=>admitGalleryHandoff(target,{detailedCockpit:true})).toThrow();
 expect(()=>admitGalleryHandoff(target,{...recipe,gripSpacing:"bogus"})).toThrow();
 expect(()=>admitGalleryHandoff(target,{...recipe,secretField:1})).toThrow();
},45000);
