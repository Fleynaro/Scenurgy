import { expect,it } from "vitest";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { macroFeatures } from "@scenurgy/generation-pack/authoring";
import type { Area, Line, VectorMap } from "@scenurgy/generation-pack";
import { rect,roadSection } from "./rural-road-audit";

const extent={min:{x:-2300,z:-2300},max:{x:2300,z:2300}};

it.each([[127,"american","modern",false],[144,"russia","medieval",false],[144,"american","modern",true]] as const)
("keeps a default country through-road between seeded towns outside the editor, seed %i",async(seed,region,era,mixed)=>{
  const town:Area={kind:"area",role:"settlement",id:"Editor-town",points:rect(-136,-120,260,269)};
  const past:Area={kind:"area",role:"context",id:"Older-west-bank",points:rect(-1258,1690,1430,730),
    context:{region:"russia",era:"medieval",tradition:"rural-croft"}};
  const map:VectorMap={version:1,mode:"exterior",seed,context:{region,era,density:.61,warmth:.48},
    features:mixed?[town,past]:[town]};
  const original=macroFeatures(map,extent,map.features).filter(i=>i.kind==="line"&&i.role==="road");
  const { prepared,issues }=prepareMap(map);
  expect(issues).toEqual([]);
  const nearby=prepared!.featuresFor(extent);
  for(const f of original) expect(nearby.features.find(q=>q.id===f.id)).toEqual(f);
  const route=nearby.features.find((f):f is Line=>f.kind==="line"&&f.id.startsWith("~auto:rural-road:"))!;
  expect(route.points.length).toBeGreaterThan(12);
  // An automatic proposal never alters the editor's area or surfaces
  // a new drawn source feature in its exported map.
  expect(prepared?.map.features).toEqual(map.features);
  const fit=await roadSection(map,route);
  expect(fit.owners).toBeGreaterThanOrEqual(15);
  expect(fit.samples).toBeGreaterThan(130);
  expect(fit.modes).toContain(region+":"+era);
  if(mixed) expect(fit.modes).toContain("russia:medieval");
  if(era==="medieval") expect(fit.instances.filter(i=>i.id.includes(route.id))
    .every(i=>!i.meshes.some(m=>m.part.includes("stripe")||m.material==="electric"))).toBe(true);
},45_000);
