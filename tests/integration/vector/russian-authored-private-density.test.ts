import { expect, it } from "vitest";
import {
  openVectorGeneration, validateMap, type Context, type Instance, type Lod,
  type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const pts = (values: readonly (readonly [number,number])[]) =>
  values.map(([x,z])=>({x,z}));
const examples = [
  {
    name: "Capital avenue",
    boundary: pts([[178,-169],[490,-160],[503,289],[175,301]]),
    density: .41, page: {x:2,z:-1},
    occupancies: [
      ["Editor-Witness",3,0,"e",1],
      ["Editor-Witness",3,0,"e",2],
      ["Editor-Witness",3,1,"e",1],
    ],
  },
  {
    name: "Seeded panel estates",
    boundary: pts([[-205,-115],[225,-113],[235,211],[-214,203]]),
    density: .43, page: {x:0,z:0},
    occupancies: [
      ["~auto:0:0:region",0,0,"s",0],
      ["~auto:0:0:region",0,0,"s",1],
      ["~auto:0:0:region",0,1,"s",0],
    ],
  },
] as const;
type Example = (typeof examples)[number];

function mapFor(ex: Example, overrides: Context = {}): VectorMap {
  const base = russiaWorldExamples.find(x=>x.name.endsWith(ex.name))?.map;
  if (!base) throw Error("Signed Editor example is missing");
  const raw: VectorMap = {
    ...base, features:[...base.features, {
      id:"Audit-inferred-or-drawn", kind:"area", role:"context",
      points:ex.boundary, context:{density:ex.density,...overrides},
    }],
  };
  // This is the same normalization as an Editor export/import.
  const good=validateMap(JSON.parse(JSON.stringify(raw)));
  expect(good.issues).toEqual([]);
  if(!good.map) throw Error("Signed low-density district was rejected");
  return good.map;
}
const id = ([town,x,z,side,bay]:readonly [string,number,number,string,number])=>
  JSON.stringify(["streets",town,"parcel",x,z,side,bay]);
const nativeRoad = (i:Instance) => i.classId==="road" || i.classId==="junction";
async function draw(gen: ReturnType<typeof openVectorGeneration>, page: Page, lod: Lod) {
  const result=await gen.page({page,lod});
  expect(result.issues).toEqual([]);
  const stamp={revision:4,epoch:1,page,lod};
  const packet=readPacket({stamp,result,elapsedMs:0},stamp);
  expect(packetBytes(packet)).toBeLessThan(8_000_000);
  return result;
}
function carriageway(grid: SurfaceGrid, i:Instance, direction:1|-1) {
  for(let z=9;z<=40;z+=.35){
    const p=offset(i.at,i.yaw,0,direction*z), s=grid.sample(p.x,p.z);
    if(s?.kind==="road") return s;
  }
  return undefined;
}
for(const ex of examples) it("settles signed local private addresses within "+ex.name, async()=>{
  const map=mapFor(ex), g=openVectorGeneration(map), receives=[];
  for(const lod of [2,1] as const){
    const r=await draw(g,ex.page,lod);
    const grid=new SurfaceGrid(r.bounds);
    for(const road of r.instances.filter(nativeRoad))
      for(const m of road.meshes) Array.from(grid.add(road,m));
    const receipt=[];
    for(const address of ex.occupancies){
      const house=r.instances.find(i=>i.id===id(address));
      if(!house) throw Error("Missing signed private address "+id(address));
      expect(house.classId).toBe("house");
      expect(house.context?.density).toBe(ex.density);
      expect(house.params?.floors).toBeGreaterThanOrEqual(1);
      expect(house.params?.floors).toBeLessThanOrEqual(2);
      expect(house.at.y).toBeCloseTo(5.23,5);
      // Physical lane in front, not a fabricated service axis or a plot
      // whose open side faces the inside of the next block.
      const road=carriageway(grid,house,1);
      expect(road?.y).toBeCloseTo(5.08,4);
      expect(carriageway(grid,house,-1)).toBeUndefined();
      receipt.push([house.id,house.at,house.yaw]);
    }
    receives.push(receipt);
  }
  expect(receives[0]).toEqual(receives[1]);
},60000);

const lease=pts([[55,47],[78,49],[77,66],[54,63]]);
const strip=pts([[66.02,51.25],[66.47,51.29],[66.35,60.90],[65.91,60.84]]);
const optionalMask=(map:VectorMap, c:Context):VectorMap=>({...map,
  features:[...map.features,{kind:"area",role:"context",id:"narrow-author-control",priority:9,points:strip,context:c}],
});
const at=(map:VectorMap,r:readonly XZ[],density:number)=>{
  const p=prepareMap(map);
  expect(p.issues).toEqual([]);
  return p.prepared?.quietDensityCovers?.(r,density);
};

it("qualifies the whole footprint and rejects nested zero and another region", async()=>{
  const ex=examples[1], clean=mapFor(ex);
  expect(at(clean,lease,.43)).toBe(true);
  const cleared=optionalMask(clean,{density:0});
  const foreign=optionalMask(clean,{region:"american"});
  for(const map of [cleared,foreign]){
    const layouts=prepareMap(map).prepared;
    expect(lease.map(p=>[layouts?.contextAt(p).density,layouts?.contextAt(p).region]))
      .toEqual(lease.map(()=>[.43,"russia"]));
    expect(at(map,lease,.43)).toBe(false);
    const out=await draw(openVectorGeneration(map),ex.page,2);
    expect(out.instances.some(i=>i.id===id(ex.occupancies[1]))).toBe(false);
    expect(out.instances.some(i=>i.id===id(ex.occupancies[0])&&i.classId==="house")).toBe(true);
  }
},60000);
