import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createResolver, LIMITS, openVectorGeneration, type Instance, type Page, type ProjectedMesh } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { tenantName } from "../../../asset-packs/buildings/commercial/facade/lettering";
import { decodeCommercial } from "../../../asset-packs/buildings/commercial/parameters";

const lots = [
  {id:JSON.stringify(["streets","~auto:0:0:region","parcel",-1,0,"n",0]),x:40.73,z:56.29,glyphs:7,indices:168},
  {id:JSON.stringify(["streets","~auto:0:0:region","parcel",0,1,"e",0]),x:123.83,z:56.32,glyphs:3,indices:90},
] as const;
const angles = [0,1,2] as const;
const legs = [
  [176,{x:-1,z:-1}],
  [176,{x:0,z:-1}],
  [138,{x:0,z:0}],
  [138,{x:0,z:1}],
] as const;
const sum = (s: unknown) => createHash("sha256").update(JSON.stringify(s)).digest("hex");
const number = (v: number) => +v.toFixed(5);
const marks = (p: string) => p.includes(".sign.letter");
const leaf = (p:string) => /\.entry\.(?:left|right)$/.test(p);
const floor = (v: Instance) => v.classId === "road" || v.classId === "public-paving" ||
  v.classId === "entry-apron" || v.classId === "terrain" || v.classId === "junction";
const series = (a:ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
function capture(i: Instance) {
  const h=createHash("sha256");
  for(const m of i.meshes) {
    h.update(JSON.stringify([m.part,m.material,m.color,m.surfaces]));
    for(const a of [m.positions,m.indices,m.normals,m.colors])if(a)h.update(series(a));
    if(m.surfaceMap)h.update(JSON.stringify(m.surfaceMap));
  }
  return h.digest("hex");
}
type Piece = [string, string, number, readonly number[]];
function geometry(i:Instance, choose:(part:string)=>boolean): Piece[] {
  const found:Piece[]=[];
  for(const m of i.meshes) for(const part of m.surfaces??[]) if(choose(part.part)) {
    const p=m.positions, idx=m.indices;
    const xyz=[];
    for(let k=part.firstIndex;k<part.firstIndex+part.indexCount;k++){
      const j=Number(idx[k])*3;
      xyz.push(number(Number(p[j])),number(Number(p[j+1])),number(Number(p[j+2])));
    }
    found.push([part.part,m.material,part.indexCount,xyz]);
  }
  return found;
}
function door(parts: Piece[]) {
  const leaves=parts.filter(p=>leaf(p[0]));
  if(!leaves.length)return;
  const xs=[],ys=[],zs=[];
  for(const [, , , a] of leaves)for(let j=0;j<a.length;j+=3){
    xs.push(Number(a[j]));ys.push(Number(a[j+1]));zs.push(Number(a[j+2]));
  }
  const width=Math.max(...xs)-Math.min(...xs),he=Math.max(...ys)-Math.min(...ys);
  return {x:number((Math.max(...xs)+Math.min(...xs))/2),z:Math.max(...zs),bottom:Math.min(...ys),
    width:number(width),height:number(he),leaves:new Set(leaves.map(a=>a[0])).size};
}

function town(seed:number) {
  const p=russiaWorldExamples.find(v=>v.map.seed===seed);
  if(!p)throw Error("Missing preset " + seed);
  return openVectorGeneration(p.map);
}
async function page(w: ReturnType<typeof town>, at:Page,lod:0|1|2) {
  const p=await w.page({page:at,lod});
  expect(p.issues).toEqual([]);
  const stamp={page:at,lod,epoch:1,revision:1};
  const bytes=packetBytes(readPacket({stamp,result:p,elapsedMs:0},stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  return {instances:p.instances,bytes};
}
const geometryTextures=(m:ProjectedMesh) => m.surfaceMap ? sum(m.surfaceMap) : "";
function inspect(i:Instance, installed: readonly Instance[]) {
  const stage=geometry(i,p=>leaf(p)||p.includes(".entry.frame")||p.includes(".awning")||p.includes(".canopy"));
  const signs=geometry(i, marks);
  const bottom=door(stage);
  if(!bottom) throw Error("No actual leaf tags on native site "+i.id+" "+i.meshes.flatMap(m=>m.surfaces??[])
    .map(s=>s.part).filter(s=>/entr|door|sign/.test(s)).slice(0,18).join(" "));
  expect(bottom.leaves).toBe(2);
  expect(bottom.width).toBeGreaterThan(1.3);
  expect(bottom.height).toBeGreaterThan(1.9);
  expect(signs.length).toBeGreaterThan(2);
  const grid=new SurfaceGrid({min:{x:-128,z:-128},max:{x:256,z:256}});
  for(const m of installed)if(floor(m))for(const d of m.meshes)Array.from(grid.add(m,d));
  // An admitted route approaches the actual forward leaves across stock
  // pavement. Sample from the threshold outward, rather than measuring
  // the distance to a decorative sign or measuring the rear of the block.
  const sample=(x:number,z:number)=>{
    const q=offset(i.at,i.yaw,x,z);
    return grid.sample(q.x,q.z);
  };
  const contact:Array<readonly [number,string,number]>=[];
  for(let d=0.04;d<=12;d+=.12) {
    const p=sample(bottom.x,bottom.z+d);
    if(!p)throw Error("No stock surface within signed entry at "+String(d));
    contact.push([number(p.y),p.kind,number(d)]);
  }
  expect(contact.some((p)=>p[1]==="walk")).toBe(true);
  expect(contact.some((p)=>p[1]==="road")).toBe(true);
  expect(Math.abs(Number(contact[0]?.[0])-(i.at.y+bottom.bottom))).toBeLessThan(.23);
  // Reports the current state, not a claim of enterable shop interiors.
  // A zero finding on this known street is a probe error, not a new opening.
  const {signScript, ...params}=i.params??{};
  return {id:i.id,at:i.at,yaw:i.yaw,params,signScript:signScript??"latin",door:bottom,contact,
    trim:sum(stage),letters:sum(signs),strokes:signs.reduce((n,s)=>n+s[2],0),
    panes:new Set(signs.map(s=>s[0])).size,
    textures:[...new Set(i.meshes.map(geometryTextures).filter(Boolean))].sort()};
}

it("keeps shop entrances and localises only selected public tenants", async () => {
  const w=town(101);
  const fixtures=[];
  for(const lod of angles) {
    const p=await page(w,{x:0,z:0},lod);
    const east=await page(w,{x:1,z:0},lod);
    const installed=[...p.instances,...east.instances];
    const shops=lots.map(loc=>{
      const item=p.instances.find(i=>i.id===loc.id);
      if(!item)throw Error("Lost exact admitted shop "+loc.id);
      expect(item.classId).toBe("commercial");
      expect(item.providerId).toBe("buildings.commercial");
      expect(item.params?.purpose).toBe("shop");
      expect(item.params?.groundUse).toBe("retail");
      expect(item.at.x).toBeCloseTo(loc.x,2);
      expect(item.at.z).toBeCloseTo(loc.z,2);
      const stock=inspect(item,installed);
      // These are the actual projected МАГАЗИН / ЕДА outlines, not just a
      // parameter flag. Check the expected emitted ranges on every tier.
      expect(stock.signScript).toBe("cyrillic");
      expect(stock.panes).toBe(loc.glyphs);
      expect(stock.strokes).toBe(loc.indices);
      return stock;
    });
    fixtures.push({lod,bytes:p.bytes,shops,roads:sum(p.instances.filter(x=>x.classId==="road"||x.classId==="junction").map(capture))});
  }
  const controls=[];
  const observedControls=new Set<string>();
  for(const [seed, at] of legs) {
    const p=await page(town(seed),at,1);
    // Nearby historic and civic suppliers and ordinary private homes must
    // not silently receive commercial displays or a larger glass slot.
    const chosen=p.instances.filter(i=>i.providerId==="russia.historic"||i.providerId==="russia.civic-commercial"||
      i.classId==="house"||i.classId==="garage-row");
    expect(chosen.length).toBeGreaterThan(0);
    for(const i of chosen) {
      expect(i.params?.signScript).toBeUndefined();
      if(seed===176) observedControls.add(i.providerId);
      if(seed===138) observedControls.add(i.classId);
    }
    controls.push({seed,at,units:chosen.map(i=>[i.id,i.params?.signScript??"latin",capture(i)])});
  }
  expect(observedControls).toContain("russia.historic");
  expect(observedControls).toContain("russia.civic-commercial");
  expect(observedControls).toContain("house");

  const resolve=createResolver([],{domain:"exterior"});
  const pinned=[];
  for(const region of ["american","russia"] as const) {
    const request={id:"authored-shop",seed:530,lod:1 as const,context:{region,era:"modern"},
      providerId:"buildings.commercial",classId:"commercial",params:{purpose:"shop",groundUse:"retail",floors:1}};
    const result=await resolve(request);
    if(!result.asset)throw Error("Missing authored storefront control: "+JSON.stringify(result.issue));
    expect(result.asset.params.signScript).toBeUndefined();
    const asset={...result.asset,at:{x:0,y:5,z:0},id:request.id,yaw:0} as Instance;
    pinned.push({region,params:asset.params,geometry:capture(asset)});
    const ascii=await resolve({...request,params:{...request.params,signScript:"latin"}});
    if(!ascii.asset)throw Error("Explicit Latin override no longer admitted: "+JSON.stringify(ascii.issue));
    const same={...ascii.asset,at:asset.at,yaw:asset.yaw,id:asset.id} as Instance;
    const {signScript,...without}=same.params??{};
    expect(signScript).toBe("latin");
    expect(without).toEqual(asset.params);
    expect(capture(same)).toBe(capture(asset));
    if(region==="russia") {
      const explicit=await resolve({...request,params:{...request.params,signScript:"cyrillic"}});
      if(!explicit.asset)throw Error("Missing explicit Cyrillic storefront: "+JSON.stringify(explicit.issue));
      const forced={...explicit.asset,at:asset.at,yaw:asset.yaw,id:asset.id} as Instance;
      const {signScript:script,...otherwise}=forced.params??{};
      expect(script).toBe("cyrillic");
      expect(otherwise).toEqual(asset.params);
      expect(geometry(forced,leaf)).toEqual(geometry(asset,leaf));
      expect(geometry(forced,marks)).not.toEqual(geometry(asset,marks));
    }
  }
  // An archived pre-localization snapshot is useful for historical A/B
  // checking, but a normal checkout always tests its current native stock.
  const destination=process.env.SHOP_RESULT;
  const reference=process.env.SHOP_BASE;
  const made={fixtures,controls,pinned};
  if(destination) writeFileSync(destination,JSON.stringify(made));
  if(reference) {
    const old=JSON.parse(readFileSync(reference,"utf8")) as typeof made;
    expect(controls).toEqual(old.controls);
    // Both sides of the reference are packet JSON. In-memory -0 on a stock
    // envelope axis serialises as 0 and is not a new physical parameter.
    expect(JSON.parse(JSON.stringify(pinned))).toEqual(old.pinned);
    for(const [k,i] of fixtures.entries()) {
      const b=old.fixtures[k];
      if(!b) throw Error("Missing baseline tier");
      expect(i.roads).toBe(b.roads);
      expect(i.bytes).toBeLessThanOrEqual(b.bytes*1.015);
      for (const [j,a] of i.shops.entries()) {
        const o=b.shops[j];
        if(!o) throw Error("Missing baseline address");
        const {signScript,letters,strokes,panes,...fixed}=a;
        const {signScript:prev,letters:oldLetters,strokes:oldStrokes,panes:oldPanes,...rest}=o;
        expect(JSON.parse(JSON.stringify(fixed))).toEqual(rest);
        expect(prev).toBe("latin");
        expect(signScript).toBe("cyrillic");
        expect(letters).not.toBe(oldLetters);
        expect(panes).toBeGreaterThanOrEqual(3);
        expect(strokes).toBeLessThanOrEqual(3 * oldStrokes);
        console.log("ShopProof", i.lod, a.id, {strokeIndices:[oldStrokes,strokes], glyphRanges:[oldPanes,panes],
          slot:[i.bytes,b.bytes], doorWidth:a.door.width, walkY:a.contact[0]?.[0]});
      }
    }
  }

  // The regular data schema still serialises Latin defaults exactly.
  // TypeScript validates against the revised native optional control.
  expect(tenantName("retail",0,"bakery")).toBe("BAKERY");
  expect(tenantName("retail",0,"bakery","cyrillic")).toBe("ПЕКАРНЯ");
  expect(tenantName("hospitality",0,"cafe","cyrillic")).toBe("КАФЕ");
  expect(tenantName("private",0,"bakery","cyrillic")).toBeUndefined();
  expect(Object.keys(decodeCommercial({}))).not.toContain("signScript");
  expect(decodeCommercial({signScript:"latin"})).toHaveProperty("signScript","latin");
  expect(decodeCommercial({signScript:"cyrillic"})).toHaveProperty("signScript","cyrillic");
}, 27_000);
