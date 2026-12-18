import {expect,it} from "vitest";
import {drawSurveyedHouse,type HouseReview} from "../../asset-packs/real-cities/perm/kondratovo/construction/surveyed-house";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
const ring=[[11000,12000],[11100,12000],[11100,11900],[11000,11900]],roof=[0,1,2,2,3,0];
const source={id:"test-joined",group:"test-joined",label:"joined",number:"test",ownerTile:"15/21490/9902",anchorTile:[21490,9902],units:16384,parts:[
 {id:"lower",height:6,rings:[ring],roof,source:[]},{id:"upper",height:12,rings:[ring],roof,source:[]}],doors:[]};
const plain:HouseReview={description:"test",sightings:[],unobserved:{family:"plain",wall:"pale",detail:"sill",bayM:3},fronts:{},raisedRoofParts:{upper:"lower"}};
const build=(opt?:HouseReview["continuousWallAt"])=>{const d=new Survey("near");drawSurveyedHouse(d,source,opt?{...plain,continuousWallAt:opt}:plain);return d.model();};
it("removes a fake intermediate eave only on an explicitly continuous wall, without changing ordinary roofs",()=>{
 const ref=build(),unchanged=build(()=>undefined);expect(unchanged).toEqual(ref);
 const parts=(m:typeof ref)=>m.meshes.flatMap(h=>h.surfaces??[]).map(s=>s.part);
 const selected=parts(build((id,i)=>i===0?(id==="lower"?"rises-above":"rises-from-below"):undefined)),before=parts(ref);
 for(const id of ["kondratovo.test-joined.lower.wall.0.0.eave","kondratovo.test-joined.upper.wall.0.0.foot"]){expect(before).toContain(id);expect(selected).not.toContain(id);}
 for(const id of ["kondratovo.test-joined.lower.wall.0.1.eave","kondratovo.test-joined.upper.wall.0.1.foot","kondratovo.test-joined.upper.wall.0.0.eave"])expect(selected).toContain(id);
});