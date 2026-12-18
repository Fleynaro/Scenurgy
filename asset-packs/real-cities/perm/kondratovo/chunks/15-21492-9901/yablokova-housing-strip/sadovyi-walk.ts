
import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import ground from "./sadovyi-streetfront.generated.json";
export const sadovyiStreetfrontReceipt=ground.source;
export const sadovyiWalk={sourceId:"14315788",tile:"15/21491/9902",sha256:"39fd682e2c16c71c71ebe1510edf2cbba0260fa0ddc78c592ae836c8fe8e47c1",
 cell:"x8-z5",points:[[776.01425,575.10216],[822.04191,529.05323]],widthM:1.55,
 meaning:"Only signed visible sidewalk strip, no crossing the barrier or inferred connection to group 6013127916"} as const;
export const sadovyiWalkBounds={"x8-z5":[775.45,492.8,855.62,575.66] as const};
export function drawSadovyiWalk(s:Survey,cell?:string){
 if(cell!==undefined&&cell!==sadovyiWalk.cell)return;
 const [a,b]=sadovyiWalk.points,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),w=sadovyiWalk.widthM*.5,
  x=-dz*w/len,z=dx*w/len;
 const at=(q:readonly number[],m:number):XYZ=>[q[0]!+m*x,.049,q[1]!+m*z];
 const materials={lane:["roadWingTarmac",.029],parking:["roadWearDark",.028],green:["roadsideTurf",.018]} as const satisfies Record<string,readonly [Ink,number]>;
 for(const kind of ["lane","parking","green"] as const){
  const [ink,y]=materials[kind],p=(v:number[]):XYZ=>[v[0]!,y,v[1]!];
  for(const [a,b,c] of ground.surfaces[kind])s.tri("kondratovo.sadovyi."+kind,kind,ink,p(a!),p(b!),p(c!),[0,1,0]);
 }
 s.quad("kondratovo.sadovyi.sourceWalk14315788","sourceFootway","footwayLinkPaving",at(a,-1),at(b,-1),at(b,1),at(a,1),[0,1,0]);
}
