import {it,expect} from "vitest";
import {Anatomy,read} from "@scenurgy/characters-pack/native";
import {parameters,resolveSpecies} from "@scenurgy/characters-pack";

const values=[0,0.25,0.5,0.75,1];
const analyze=(name:string,v:number)=>{
 const pin=parameters({height:1.74,fat:0.46,muscle:0.5,femininity:0,maturity:0,
 [name]:name==="height"?1.45+0.65*v:v});
 return new Anatomy(resolveSpecies(pin));
};
function distance(a:Anatomy,b:Anatomy){
 let sum=0;
 for(let i=0;i<3*13380;i++)sum+=(read(a.points,i)-read(b.points,i))**2;
 return Math.sqrt(sum/13380);
}
function height(mesh:Anatomy){
 let lo=Infinity,hi=-Infinity;
 for(let i=1;i<3*13380;i+=3){
   lo=Math.min(lo,read(mesh.points,i));
   hi=Math.max(hi,read(mesh.points,i));
 }
 return hi-lo;
}

it("continuously changes actual stature and independent muscle, fat and body-shape channels",()=>{
 for(const key of ["height","fat","muscle","femininity"]){
   const sequence=values.map(v=>analyze(key,v));
   const exact=sequence.map(height);
   const adjacent=sequence.slice(1).map((mesh,i)=>distance(read(sequence,i),mesh));
   for(const [i,row] of sequence.entries()){
     const v=read(values,i);
     expect(height(row)).toBeCloseTo(key==="height"?1.45+0.65*v:1.74,6);
     const before=analyze(key,Math.max(0,v-1e-6)),after=analyze(key,Math.min(1,v+1e-6));
     expect(distance(before,after)).toBeLessThan(1e-5);
   }
   expect(Math.min(...adjacent)).toBeGreaterThan(0.0001);
   // Test evidence, not benchmark timing or a clinical estimate.
   console.log(key,"heights cm",exact.map(h=>+(100*h).toFixed(1)),
     "adjacent RMS mm",adjacent.map(t=>+(t*1000).toFixed(2)));
 }
});
