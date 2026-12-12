import {describe,expect,it} from "vitest";
import {createCosmosAsteroid,createCosmosGalaxy,createCosmosNebulaCloud,createCosmosPlanetSurface,createCosmosRing,createCosmosSphere,createCosmosStarSurface,cosmosHash} from "@scenurgy/cosmos-pack";

describe("cosmos geometry kernels",()=>{
  it("rebuilds a planet deterministically with bounded topology",()=>{
    const a=createCosmosSphere({segments:32,seed:17,relief:0.04,frequency:5});
    const b=createCosmosSphere({segments:32,seed:17,relief:0.04,frequency:5});
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(a.indices.length).toBe(32*16*6);
    expect(a.normals.length).toBe(a.positions.length);
  });
  it("keeps ring indices inside the generated annulus",()=>{
    const options={innerRadius:1.2,outerRadius:2.4,segments:64,bands:8,seed:3,thickness:0.2};
    const ring=createCosmosRing(options);
    expect(()=>createCosmosRing({...options,thickness:1})).toThrow(/ring thickness/u);
    expect(ring.positions.length/3).toBe(65*9);
    expect(ring.indices.every(i=>i<ring.positions.length/3)).toBe(true);
  });
  it("produces finite irregular asteroid geometry",()=>{
    const mesh=createCosmosAsteroid({segments:48,seed:8,irregularity:0.2,elongation:[1.3,0.8,1],craterDensity:0.6,lod:2});
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.indices.length).toBe(15*7*6);
  });
  it("creates deterministic nebula filaments with bounded physical fields",()=>{
    const options={count:256,seed:19,radius:50,thickness:8,filaments:7,clumpiness:0.6,turbulence:0.4,dustOpacity:0.3,ionization:0.8,temperatureK:12000,lod:0 as const};
    const a=createCosmosNebulaCloud(options),b=createCosmosNebulaCloud(options);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(a.density.every(v=>v>=0&&v<=1)).toBe(true);
    expect(a.temperatureK.every(v=>v>=9600&&v<=14400)).toBe(true);
    expect(a.ionization.every(v=>v>=0&&v<=1)).toBe(true);
    expect(createCosmosNebulaCloud({...options,lod:2}).positions.length).toBeLessThan(a.positions.length);
  });
  it("creates independent planet elevation, climate, ocean, ice and biome fields",()=>{
    const planet=createCosmosPlanetSurface({segments:48,seed:31,relief:0.06,continentScale:2.4,oceanCoverage:0.72,mountainRuggedness:0.8,volcanism:0.2,craterDensity:0.15,polarIce:0.9,climateContrast:1,moisture:0.55,lod:0});
    const count=planet.positions.length/3;
    expect(planet.elevation.length).toBe(count);
    expect(planet.oceanMask.every(v=>v>=0&&v<=1)).toBe(true);
    expect(planet.oceanMask.reduce((sum,value)=>sum+value,0)/planet.oceanMask.length).toBeGreaterThan(0.5);
    expect(planet.iceMask.some(v=>v>0.5)).toBe(true);
    expect(planet.temperature.every(v=>v>=0&&v<=1)).toBe(true);
    expect(planet.biomeIndex.every(v=>v<=7)).toBe(true);
  });
  it("creates bounded photosphere temperature and magnetic maps",()=>{
    const a=createCosmosStarSurface({segments:24,seed:4,granulation:0.7,spotCoverage:0.25,magneticComplexity:0.8});
    expect(a.temperatureFactor.length).toBe(a.positions.length/3);
    expect(a.magneticMask.every(v=>v>=0&&v<=1)).toBe(true);
    expect(a.temperatureFactor.every(v=>v>=0.35&&v<=1.1)).toBe(true);
  });
  it("supports different galaxy morphologies deterministically",()=>{
    const common={count:128,seed:11,radius:80,thickness:8,arms:4,tightness:0.6,bulge:0.4,dust:0.2};
    const spiral=createCosmosGalaxy({...common,morphology:"spiral"});
    const elliptical=createCosmosGalaxy({...common,morphology:"elliptical"});
    const barred=createCosmosGalaxy({...common,morphology:"barred-spiral"});
    expect(Array.from(spiral.positions)).not.toEqual(Array.from(elliptical.positions));
    expect(Array.from(spiral.positions)).not.toEqual(Array.from(barred.positions));
  });
  it("creates deterministic galaxy populations",()=>{
    const options={count:200,seed:91,radius:100,thickness:4,arms:3,tightness:0.7,bulge:0.3,dust:0.2};
    const a=createCosmosGalaxy(options),b=createCosmosGalaxy(options);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(a.positions.length).toBe(600);
  });
  it("reduces real geometry and population costs across three LODs",()=>{
    const sphere=(lod:0|1|2)=>createCosmosSphere({segments:64,seed:2,relief:0.02,frequency:5,lod}).indices.length;
    const planet=(lod:0|1|2)=>createCosmosPlanetSurface({segments:64,seed:2,relief:0.04,continentScale:2,oceanCoverage:0.6,mountainRuggedness:0.5,volcanism:0.1,craterDensity:0.2,polarIce:0.6,climateContrast:1,moisture:0.5,lod}).indices.length;
    const ring=(lod:0|1|2)=>createCosmosRing({innerRadius:1.2,outerRadius:2.4,segments:128,bands:16,seed:2,thickness:0.2,lod}).indices.length;
    const asteroid=(lod:0|1|2)=>createCosmosAsteroid({segments:96,seed:2,irregularity:0.2,elongation:[1,1,1],craterDensity:0.4,lod}).indices.length;
    const galaxy=(lod:0|1|2)=>createCosmosGalaxy({count:1000,seed:2,radius:100,thickness:3,arms:3,tightness:0.5,bulge:0.2,dust:0.1,lod}).positions.length;
    for(const cost of [sphere,planet,ring,asteroid,galaxy]){
      expect(cost(0)).toBeGreaterThan(cost(1));
      expect(cost(1)).toBeGreaterThan(cost(2));
    }
  });
  it("rejects invalid tessellation and unbounded particle budgets",()=>{
    expect(()=>createCosmosSphere({segments:2,seed:1,relief:0.1,frequency:2})).toThrow();
    expect(()=>createCosmosGalaxy({count:300_000,seed:1,radius:10,thickness:1,arms:2,tightness:0.5,bulge:0.2,dust:0})).toThrow();
  });
  it("hashes by address rather than call order",()=>{
    expect(cosmosHash(1,9,4)).toBe(cosmosHash(1,9,4));
    expect(cosmosHash(1,9,4)).not.toBe(cosmosHash(1,9,5));
  });
});
