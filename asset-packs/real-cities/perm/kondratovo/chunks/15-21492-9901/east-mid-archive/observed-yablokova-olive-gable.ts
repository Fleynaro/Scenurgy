import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import type {BaseFacadeWall} from "../../../construction/base-facade";
import mosaic from "./observed-yablokova-olive-gable.generated.json";

export const yablokovaOliveGable={
 owner:"4556209861",part:"4555972341",tile:"15/21492/9901",record:1333,edge:6,
 lengthM:12.43145,heightM:21,bearing:232.25437,
 firstUsableRank:2,primary:"1408515996_648900068_23_1691905098",
 confirmation:"1408515369_648899327_23_1691905101",
} as const;

const colors={
 olive:"yablokovaGableOlive",oxide:"yablokovaGableOxide",orange:"yablokovaGableOrange",deepOlive:"yablokovaGableDeepOlive",
} as const satisfies Record<keyof typeof mosaic,Ink>;

/** Paint only the observed blind exterior. The stylized polygon masks meet
 * on the original wall plane; there is no layered paint mesh or photo texture. */
export function paintYablokovaOliveGable(s:Survey,g:string,part:string,poly:number,r:number,edge:number,w:BaseFacadeWall){
 const e=yablokovaOliveGable;
 if(g!==e.owner||part!==e.part||poly||r||edge!==e.edge||w.bottom!==0||w.top!==e.heightM||w.entriesAt?.length)return;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.outward;
 const bearing=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-e.lengthM)>.025||Math.abs(bearing-e.bearing)>.12)return;
 const pre=w.id+".oliveGable",N:XYZ=[n[0],0,n[1]],bottom=.24;
 const point=(u:number,y:number):XYZ=>[w.a[0]+u*dx,y,w.a[1]+u*dz];
 s.quad(pre+".plinth","oliveGableDarkBase","civicFoundation",point(0,0),point(1,0),point(1,bottom),point(0,bottom),N);
 // In the two outward camera views the archived edge runs right-to-left.
 const facing=(u:number,v:number)=>point(1-u,w.top-(w.top-bottom)*v);
 for(const key of Object.keys(colors) as (keyof typeof colors)[]){
  for(const [u,v,a,b,c,d] of mosaic[key]){
   s.tri(pre+"."+key,"oliveGablePaint",colors[key],facing(u!,v!),facing(a!,b!),facing(c!,d!),N);
  }
 }
 return {windowCount:0,schematicEntrances:0};
}
