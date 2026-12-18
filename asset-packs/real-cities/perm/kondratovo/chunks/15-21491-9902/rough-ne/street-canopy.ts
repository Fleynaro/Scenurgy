import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {roughNortheast} from "../../../rough-ne/shell";

export interface ShelteredFront {
 readonly edge:number;
 readonly boards:readonly Ink[];
 readonly plinth:Ink;
 readonly screenTop:number;
}
export interface StreetCanopyRecipe {
 readonly id:string;
 readonly title:string;
 readonly highEasting:1|-1;
 readonly fall:number;
 readonly rafters:Ink;
 readonly roof:Ink;
 readonly witnesses:readonly string[];
 readonly sides:readonly ShelteredFront[];
}
/** Outdoor roof shape from the two public approaches. The exact plan,
 * triangle indexing, max source elevation and archive inspection mode are
 * retained. These similar canopies share construction, not location,
 * colour layout, roof orientation or authored faces. */
export function streetCanopy(sourceCell:unknown,recipe:StreetCanopyRecipe){
 const draft=roughNortheast(sourceCell,{id:recipe.id,class:"outbuilding",boundary:"inside",numbers:[],
  residentialParts:[],stations:recipe.witnesses});
 const part=draft.source.parts[0],shape=part?.polys[0],ring=shape?.rings[0];
 if(!part||part.h===null||part.h<2.1||!shape||!ring||ring.length!==4||
    draft.source.parts.length!==1||part.polys.length!==1||shape.rings.length!==1)return draft;
 const max=part.h,low=max-recipe.fall,xs=ring.map(p=>p[0]/100);
 const minX=Math.min(...xs),span=Math.max(...xs)-minX;
 if(!(span>1))return draft;
 const slope=(x:number)=>low+recipe.fall*(recipe.highEasting>0?(x-minX)/span:1-(x-minX)/span);
 const roofVertex=([x,z]:readonly[number,number]):XYZ=>[x/100,slope(x/100),z/100];
 const roofRing=ring.map(roofVertex);
 const verts=[...ring,...(shape.extra??[])].map(roofVertex),triangles:(readonly[XYZ,XYZ,XYZ])[]=[];
 for(let i=0;i<shape.roof.length;i+=3)triangles.push([verts[shape.roof[i]!]!,verts[shape.roof[i+1]!]!,verts[shape.roof[i+2]!]!]);
 const side=(edge:number)=>recipe.sides.find(f=>f.edge===edge);
 const border=roofRing.map(()=>[]);
 const reviewed:VerifiedSource={...draft.source,ownerTile:"15/21491/9902",label:recipe.title,
  pitched:{part:part.id,eaveM:low,triangles,borders:border}};
 const envelope=observedFrontage(reviewed,{
  heading:recipe.title,category:"Дома",
  description:"Видимые панели, стойки и просвет под односкатной кровлей. Скрытые цвета условны. Просвет под крышей виден насквозь с двух уличных направлений; интерьер и доступ не добавлены.",
  witnesses:recipe.witnesses,mainInk:"panelConcrete",base:"stone",roof:recipe.roof,gableInk:"panelConcrete",
  partNamespace:"kondratovo.ne",openSide:()=>true,
  draw(w,mode){
   if(mode!=="panorama")return;
   const seen=side(w.edge),f=seen??{boards:["panelConcrete"] as const,plinth:"baseGray" as const,screenTop:1.72};

   const L=w.length,a=roofRing[w.edge]![1],b=roofRing[(w.edge+1)%roofRing.length]![1],y=(u:number)=>a+(b-a)*u/L;
   const edgePad=.061,head=.043;
   w.strut("sunshadeRail",recipe.rafters,edgePad,y(edgePad)-head,L-edgePad,y(L-edgePad)-head,head);
   // Three of the observed principal supports survive at Far. Every post
   // reaches grade and meets the same slanting edge that the roof uses.
   const positions=!seen||w.lod==="far"?[edgePad,L*.50,L-edgePad]:[edgePad,L*.24,L*.52,L*.77,L-edgePad];
   for(const [i,u] of positions.entries()){
    const top=y(u)-.025;
    w.solid("shelterPost."+i,"structuralPost",recipe.rafters,u,top*.5,.078,top,.078);
   }
   w.solid("shelterPlinth","lowerScreen",f.plinth,L*.50,.349,L-2*edgePad,.485,.057);
   for(const [i,ink] of f.boards.entries()){
    const from=edgePad+(L-2*edgePad)*i/f.boards.length,to=edgePad+(L-2*edgePad)*(i+1)/f.boards.length;
    const foot=.60;
    // The top strip is genuinely empty. Do not fake the public space
    // above the boards with a dark opaque backing or add unseen access.
    w.solid("shelterBoard."+i,"paintedExteriorPanel",ink,(from+to)*.5,(foot+f.screenTop)*.5,to-from-.013,
     f.screenTop-foot,.053);
   }
   w.strut("boardHead",recipe.rafters,edgePad,f.screenTop,L-edgePad,f.screenTop,.027,-.004);
  },
 });
 const place:typeof draft.place=(scene,mode="panorama")=>{
  if(mode==="archive")return draft.place(scene,mode);
  envelope.place(scene,mode);
  return {windows:0,doors:0,unknown:0};
 };
 return {...draft,place,card:{...envelope.card,id:draft.card.id,category:draft.card.category}};
}
