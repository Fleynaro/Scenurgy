import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,drawNorthwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {upperStroiteleyFrontages,paintUpperStroiteleyFrontage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-upper-frontages";
const draw=(s:Survey,id:string,i:number)=>{
 const w=northwestHousing[id]?.walls[i];if(!w)throw Error("Missing source wall");
 return paintUpperStroiteleyFrontage(s,id,i,[w[0]!,w[1]!,w[2]!,w[3]!,w[4]!,w[5]!],[0,0]);
};
const faces=(d:Survey)=>d.model().meshes.flatMap(m=>m.surfaces??[]);
describe("Upper Stroiteley mapped residential entries and two visible frontages",()=>{
 it("binds all six entry pads to original archive wall projections within the original offset",()=>{
  const keys:string[]=[];
  for(const [id,p] of Object.entries(upperStroiteleyFrontages)){
   const here=northwestHousing[id]!;
   for(const [k,list] of Object.entries(p.entries)){
    const i=+k,[lo,_hi,x,z,X,Z]=here.walls[i]!;
    expect(lo).toBe(0);
    const len=Math.hypot(X!-x!,Z!-z!);
    const s=new Survey("near");expect(draw(s,id,i)).toBe(true);
    for(const entry of list){
     expect(entry.u).toBeGreaterThan(1.7);expect(entry.u).toBeLessThan(len-1.7);
     const u=x!+(X!-x!)*entry.u/len,v=z!+(Z!-z!)*entry.u/len;
     expect(Math.hypot(u-entry.source[0],v-entry.source[1])).toBeLessThan(.145);
     expect(faces(s).filter(r=>r.part.endsWith(".entrance."+entry.id+".landing"))).toHaveLength(1);
     if(entry.visible==="archive")expect(faces(s).some(r=>r.part.endsWith(".entrance."+entry.id+".canopy"))).toBe(false);
     keys.push(entry.id);
    }
   }
  }
  expect(new Set(keys).size).toBe(6);
 });
 it("keeps the mural wall blind and reduces far details without disturbing the original roofs",()=>{
  const target="3445054035";
  const n=new Survey("near"),f=new Survey("far");
  expect(draw(n,target,4)).toBe(true);expect(draw(f,target,4)).toBe(true);
  expect(faces(n).some(m=>m.part.includes(".mural"))).toBe(true);
  expect(faces(n).some(m=>/\.window|Loggia|Door/.test(m.part))).toBe(false);
  expect(faces(n).reduce((a,r)=>a+r.indexCount,0)).toBeGreaterThan(faces(f).reduce((a,r)=>a+r.indexCount,0));
  const other=new Survey("near");expect(draw(other,"3512143415",0)).toBe(true);
  const c=new Survey("near");expect(drawNorthwestHousing(c,"x9-z14")).toBeGreaterThan(0);
  expect(faces(c).some(m=>m.part.endsWith(".b3512143415.roof"))).toBe(true);
  expect(faces(c).some(m=>m.part.includes(".b3512143415.face23"))).toBe(true);
 });
});
