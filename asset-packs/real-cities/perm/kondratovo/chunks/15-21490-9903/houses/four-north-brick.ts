import type {Ink,LOD} from "../../../../../construction/observed-model";

/** One surveyed north-facing masonry chain on house 105887111. The enum here
 * addresses immutable outer-ring edges, not game chunks or a radial guess.
 * It ends at the two real returns; the photographed western red bays and
 * their under-storey shop finish do not join this chain. */
export const fourNorthPlinthM=.92;
export function isFourNorthWall(part:string,ring:number,edge:number) {
 return part==="105887111"&&ring===0&&edge>=13&&edge<=33;
}

type DrawRect=(id:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,d:number)=>void;
type DrawBox=(id:string,kind:string,ink:Ink,u:number,y:number,d:number,w:number,h:number,gauge:number)=>void;
type NorthFront={
 readonly id:string;readonly edge:number;readonly length:number;readonly lod:LOD;
 readonly floors:number; readonly floorDatum:(fl:number)=>number;
 readonly rect:DrawRect; readonly box:DrawBox;
};
/** Only the three clear vertical banks. The short masonry steps already
 * exist in the source ring. The architectural sill/reveal is light relief
 * on that frontage, not a displaced outline or a map height correction. */
const loggias:ReadonlyMap<number,readonly [left:number,right:number,lights:number]>=new Map([
 [19,[.09,.883,8]], [23,[.083,.891,7]], [27,[.089,.868,7]],
]);
const windowGlass=["smokeGlass","glass2","skyGlass","smokeGlass","curtain","skyGlass","glass2"] as const;

export function fourNorthGlazing({id,edge,length,lod,floors,floorDatum,rect,box}:NorthFront){
 const survey=loggias.get(edge);if(!survey)return undefined;
 const [a,b,lights]=survey,left=a*length,right=b*length,rows=Math.min(5,floors),width=right-left,u=(left+right)/2;
 const opening=1.29;
 for(let fl=0;fl<rows;fl++){
  const y=floorDatum(fl)+1.74,k=id+".northLightBand."+fl,sillY=y-opening/2;
  if(lod==="near"){
   box(k+".paleApron","northMasonryApron","pale",u,sillY-.225,.105,width+.13,.405,.21);
   box(k+".reveal","northGlazedReveal","frame",u,y,.106,width,opening,.212);
   box(k+".drip","northWindowSill","sill",u,sillY-.029,.142,width+.095,.066,.284);
  }else{
   rect(k+".paleApron","northMasonryApron","pale",u,sillY-.225,width+.13,.405,.170);
   rect(k+".reveal","northGlazedReveal","frame",u,y,width,opening,.212);
   if(lod==="mid")rect(k+".drip","northWindowSill","sill",u,sillY-.029,width+.095,.066,.279);
  }
  const panes=lod==="far"?3:lights,step=width/panes;
  for(let pane=0;pane<panes;pane++){
   rect(k+".glass."+pane,"northWindowPane",windowGlass[(edge+pane+fl*2)%windowGlass.length]!,
    left+(pane+.5)*step,y+.007,step-(lod==="far"?.072:.061),opening-.12,.221);
  }
 }
 return {left,right,rows};
}
