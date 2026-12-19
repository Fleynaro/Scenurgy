import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {WestKamskayaShape} from "./index";
/** Keep every signed wall endpoint and cap triangle; only adjust material and surface elevation. */
export function sheetShell(s:Survey,g:WestKamskayaShape,o:XZ,k:string,wall:Ink,top:Ink,height:(x:number,z:number)=>number){
 const v=(x:number,y:number,z:number):XYZ=>[x-o[0],y,z-o[1]];
 for(const [i,w] of g.walls.entries()){
  const [,,x,z,X,Z]=w as [number,number,number,number,number,number];
  s.quad(k+".wall"+i,"observedAncillaryWall",wall,v(x,0,z),v(X,0,Z),v(X,height(X,Z),Z),v(x,height(x,z),z),[Z-z,0,x-X]);
 }
 for(const t of g.tops){
  const [,x,z,X,Z,U,V]=t as [number,number,number,number,number,number,number];
  s.tri(k+".roof","observedAncillaryRoof",top,v(x,height(x,z),z),v(X,height(X,Z),Z),v(U,height(U,V),V),[0,1,0]);
 }
}
