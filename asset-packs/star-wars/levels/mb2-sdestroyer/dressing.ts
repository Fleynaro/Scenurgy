import type { Vec3 } from "@scenurgy/contracts";
import { cargoModule, type CargoCase } from "./cargo";
import { buildStructure, surveyedLayout, metresPerUnit, surveyOrigin, type Layout } from "./layout";
import { type Detail, Structure } from "./modules";

/** Additional measured props, grouped separately from the already-tested
 * load-bearing recipe. The source lists them as breakables; this private
 * representation uses solid stationary cargo only, not a damage system. */
const cargoRows = [
  [263,5565,5622,8,66,-3232,-3174],
  [264,3256,3352,8,104,-1904,-1808],
  [265,2754,2811,8,66,-2934,-2877],
  [266,2069,2126,8,66,-2880,-2822],
  [267,1248,1344,8,104,-5160,-5064],
  [268,1896,1992,8,104,-5416,-5320],
  [269,1797,1854,8,66,-5688,-5630],
  [281,2773,2830,8,66,-3200,-3142],
  [283,2469,2526,8,66,-1843,-1786],
  [284,2378,2435,8,66,-2170,-2112],
  [285,2714,2771,8,66,-1646,-1589],
  [286,2805,2862,8,66,-1320,-1262],
  [287,4181,4238,8,66,-1974,-1917],
  [288,3854,3912,8,66,-1883,-1826],
] as const;

/** Exact source extents are a placement witness, not a license to import
 * vertex, trim or bump maps. Tunable procedural case dimensions and two
 * calibrated size families from the same existing case builder. */
export function measuredAdditionalCargo(unit=metresPerUnit, origin:Vec3=surveyOrigin): readonly CargoCase[] {
  return cargoRows.map(([n,x0,x1,y0,y1,z0,z1]):CargoCase=>{
    const large=x1-x0>80;
    return {
      id:"structure.cargo.c"+String(n).padStart(4,"0"),
      at:[((x0+x1)/2-origin[0])*unit,(y0-origin[1])*unit,((z0+z1)/2-origin[2])*unit],
      width:(x1-x0)*unit, depth:(z1-z0)*unit, height:(y1-y0)*unit,yaw:0,
      bevel:large ? .10 : .061,finish:large||n%3===0?"cargo-charcoal":"cargo-olive", hardware:true,
    };
  });
}
const RENDER_BUDGET = [2800,1600,168] as const;

/** The repeatable cargo layer cannot silently spend the fixed shell's Far
 * budget. Both finish families still draw all silhouettes at Far. The
 * complete authored geometry is used for static collision at every tier. */
export function buildCargoDressing(detail:Detail,cases:readonly CargoCase[]) {
  if(detail!==0&&detail!==1&&detail!==2)throw new RangeError("Unknown cargo detail");
  if(cases.length>14||new Set(cases.map(c=>c.id)).size!==cases.length)
    throw new RangeError("Duplicate or over-budget cargo dressing");
  const w=new Structure();
  for(const c of cases) {
    // The full Near fastener set belongs to the broad and darker cases.
    // Small olive cargo retains its fitted body, cap, skids and steel
    // bands. Only ornamental fasteners are omitted, not solid faces.
    const drawDetail=detail===0&&c.width<1&&c.finish==="cargo-olive" ? 1 : detail;
    cargoModule(w,c,drawDetail);
  }
  const contact=new Float32Array(w.contact);
  const visible=detail===2?new Structure():w;
  if (detail===2) for(const c of cases) {
    // All installed measured boxes are axis-aligned. A yaw parameter remains
    // usable on independently rebuilt layouts through the same coarse frame.
    const C=Math.cos(c.yaw),S=Math.sin(c.yaw),h=c.width/2,d=c.depth/2;
    visible.prism(c.id+".body",c.finish,[-h,h,0,d*2,0,d*2],
      (u,v,down)=>[
        c.at[0]+u*C+(v-d)*S,c.at[1]+c.height-down,c.at[2]-u*S+(v-d)*C,
      ],c.height,true,false);
  }
  const meshes=visible.draws();
  const triangles=meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
  if(triangles>RENDER_BUDGET[detail]) throw new RangeError("MB2 cargo draw budget: "+detail+" "+triangles);
  return {meshes,contact,triangles};
}

/** Private complete presentation entry. Keeps source mesh bytes and any
 * registration out of the public app; original shell is built once. */
export function buildDressedLevel(
  detail:Detail,
  layout:Layout=surveyedLayout(),
  cases:readonly CargoCase[]=measuredAdditionalCargo(),
) {
  const published=new Set(layout.cargo?.map(c=>c.id));
  if(cases.some(c=>published.has(c.id))) throw new RangeError("A fixed cargo body cannot also be dressed");
  const fix=buildStructure(layout,detail), props=buildCargoDressing(detail,cases);
  const contact=new Float32Array(fix.contact.length+props.contact.length);
  contact.set(fix.contact); contact.set(props.contact,fix.contact.length);
  return {...fix,contact,meshes:[...fix.meshes,...props.meshes],tri:fix.tri+props.triangles,
    shellTriangles:fix.tri,dressingTriangles:props.triangles,shellContactElements:fix.contact.length};
}
