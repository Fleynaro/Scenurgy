import {describe,expect,it} from "vitest";
import {createCosmosSphere,createCosmosAsteroid} from "../../../asset-packs/cosmos/geometry";
function firstTriangleDot(mesh:{positions:Float32Array;indices:Uint32Array}):number {
 const [ia,ib,ic]=mesh.indices,ax=mesh.positions[ia*3],ay=mesh.positions[ia*3+1],az=mesh.positions[ia*3+2];
 const ux=mesh.positions[ib*3]-ax,uy=mesh.positions[ib*3+1]-ay,uz=mesh.positions[ib*3+2]-az;
 const vx=mesh.positions[ic*3]-ax,vy=mesh.positions[ic*3+1]-ay,vz=mesh.positions[ic*3+2]-az;
 const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
 return nx*ax+ny*ay+nz*az;
}
describe("cosmos surface winding",()=>{
 it("winds displaced spherical surfaces outwards",()=>{
  expect(firstTriangleDot(createCosmosSphere({segments:32,seed:4,relief:0.02,frequency:4}))).toBeGreaterThan(0);
 });
 it("winds ellipsoidal asteroid surfaces outwards",()=>{
  expect(firstTriangleDot(createCosmosAsteroid({segments:32,seed:4,irregularity:0.1,elongation:[1.2,0.9,1],craterDensity:0.3,lod:1}))).toBeGreaterThan(0);
 });
});
