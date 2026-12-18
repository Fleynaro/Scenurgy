import type {XYZ} from "../../../../../construction/observed-model";
import type {VerifiedSource} from "../../../construction/observed-frontage";

type Roof=NonNullable<VerifiedSource["pitched"]>;
/** Roof stock for these leaf builders only. Retain the four existing corners,
 * pick the two observed opposing gable ends, and keep the archived maximum. */
export function quadFrontageRoof(source:{id:string;parts:readonly {h:number;polys:readonly {rings:readonly number[][][]}[]}[]},end:0|1|2|3,eaveM:number):Roof{
 const p=source.parts[0]!,ring=p.polys[0]!.rings[0]!;
 if(source.parts.length!==1||p.polys.length!==1||ring.length!==4||p.h<=eaveM)throw Error("Invalid source gable: "+source.id);
 const P=(i:number):XYZ=>{const [x,z]=ring[(end+i)%4]!;return [x!/100,eaveM,z!/100];};
 const a=P(0),b=P(1),c=P(2),d=P(3),high=(u:XYZ,v:XYZ):XYZ=>[(u[0]+v[0])/2,p.h,(u[2]+v[2])/2];
 const R=high(a,b), S=high(c,d),sign=Math.sign(ring.reduce((sum,v,i)=>{const u=ring[(i+1)%4]!;return sum+v[0]!*u[1]!-u[0]!*v[1]!;},0));
 const out=(u:XYZ,v:XYZ):XYZ=>{const dx=v[0]-u[0],dz=v[2]-u[2],l=Math.hypot(dx,dz);return [sign*dz/l,0,-sign*dx/l];};
 return {part:source.id,eaveM,triangles:[[b,c,S],[b,S,R],[d,a,R],[d,R,S]],borders:[],
  risers:[{points:[a,b,R,R],outward:out(a,b)},{points:[c,d,S,S],outward:out(c,d)}]};
}
