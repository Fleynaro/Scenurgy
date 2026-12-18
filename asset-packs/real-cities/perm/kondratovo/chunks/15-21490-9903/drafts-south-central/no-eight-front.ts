import type {Survey,Ink,XYZ} from "../../../../../construction/observed-model";
import type {ScOwner} from "./draw";
/** Four 2023 street stations show the separate RESIDENTIAL, saw-tooth brick
 * part of #8. Keep its recorded outside wall at the actual native step.
 * Recess glazing inward; do not add another row of balconies outside the map.
 * The attached low part and the blind western face are NOT photo-authored. */
export const no8FrontEvidence={
 group:"57227805",residentialPart:"105880217",streetEdges:[23,25,27,29,31,33],
 stations:["1408431116_649028140_23_1691909203","1408431325_649026512_23_1691909207","1408431462_649025411_23_1691909209","1408431564_649024513_23_1691909212"],
 note:"The close eastern photographs establish the stepped wing, cream silicate masonry, pale three-part enclosed loggias, discrete smaller windows and one timber glazing set. Decoration/registers on the unseen side, private access, and interiors are not reconstructed.",
} as const;
export function drawNoEightFront(s:Survey,config:ScOwner) {
 if(s.lod==="far")return;
 const rec=config.group.parts.find(p=>p.id===no8FrontEvidence.residentialPart)!,ring=rec.polys[0]!.rings[0]!;
 for(const edge of no8FrontEvidence.streetEdges){
  const a=ring[edge]!,b=ring[edge+1]!,l=Math.hypot(b[0]-a[0],b[1]-a[1])/100,ux=(b[0]-a[0])/(100*l),uz=(b[1]-a[1])/(100*l),nx=-uz,nz=ux,normal:XYZ=[nx,0,nz],id="sc.no8.e"+edge;
  const at=(u:number,h:number,n=0):XYZ=>[a[0]/100+ux*u+nx*n,h,a[1]/100+uz*u+nz*n];
  const face=(suffix:string,role:string,ink:Ink,u:number,v:number,lo:number,hi:number,n=0)=>{if(v-u<.001||hi-lo<.001)return;
   s.quad(id+suffix,role,ink,at(u,lo,n),at(v,lo,n),at(v,hi,n),at(u,hi,n),normal);};
  const masonry=(u:number,v:number,lo:number,hi:number)=>face(".wall","observedCreamBrickFace","pale",u,v,lo,hi);
  const bay=(k:string,u:number,v:number,lo:number,hi:number,deep:number,wide:boolean,timber:boolean)=>{
   const w=v-u;const N=s.lod==="near"?3:2,frame:Ink=timber?"shopWalnut":"frame";
   // Cavity side walls and a lintel stop the window becoming a dark decal.
   for(const [side,t] of [[-1,u],[1,v]] as const)s.quad(id+".reveal","brickWindowReveal","pale",at(t,lo,0),at(t,lo,-deep),at(t,hi,-deep),at(t,hi,0),[-ux*side,0,-uz*side]);
   s.quad(id+".lintel","windowLintel","seamConcrete",at(u,hi,0),at(v,hi,0),at(v,hi,-deep),at(u,hi,-deep),[0,-1,0]);
   s.quad(id+".sill","windowSill","sill",at(u,lo,.045),at(v,lo,.045),at(v,lo,-deep),at(u,lo,-deep),[0,1,0]);
   face(".glass"+k,wide?"enclosedLoggia":"ordinaryBay",wide?"glass2":"smokeGlass",u,v,lo,hi,-deep);
   const count=wide?N:2,offset=-deep+.017,fw=s.lod==="near"?.065:.093;
   for(let j=0;j<=count;j++){const pos=u+w*j/count;face(".mullion"+k,"observedWindowFrame",frame,Math.max(u,pos-fw/2),Math.min(v,pos+fw/2),lo,hi,offset);}
   face(".winHead"+k,"windowHead",frame,u,v,hi-.055,hi,offset);face(".winToe"+k,"windowToe",frame,u,v,lo,lo+.058,offset);
   if(timber&&s.lod==="near")face(".timberRail"+k,"timberTransom",frame,u,v,hi-.37,hi-.33,offset+.002);
  };
  // Each 6.35m saw-tooth wing has one broad glazed opening on the north end
  // and a narrower domestic window on the south end. Their enclosing brick
  // is kept at the recorded 1:1 edge on every LOD.
  for(let f=0;f<5;f++){
   const floor=f*3.0,top=(f+1)*3.0,lo=floor+(f===0?1.00:.83),hi=floor+2.32;
   const wide:[number,number]=[.19,Math.min(l*.49,3.10)],narrow:[number,number]=[l*.69,l*.91],
    // The sample doorway is exactly where the original map put it; the broad
    // opening above its wall is not copied down across that door.
    useWide=!(f===0&&edge===29),open:[number,number,boolean][]=[];
   if(useWide)open.push([wide[0],wide[1],true]);open.push([narrow[0],narrow[1],false]);
   masonry(0,l,floor,lo);masonry(0,l,hi,top);let end=0;
   for(const [u,v,w] of open){masonry(end,u,lo,hi);bay("."+f+(w?"L":"W"),u,v,lo,hi,w?.31:.115,w,edge===27&&f===1&&w);end=v;}
   masonry(end,l,lo,hi);
   if(useWide&&s.lod==="near")face(".ledge","slenderBalconyDrip","seamConcrete",wide[0]-.05,wide[1]+.05,lo-.105,lo-.025,.041);
  }
  face(".plinth","observedMineralPlinth","seamConcrete",.005,l-.005,.02,.49,.006);
  face(".cap","slimParapetCap","fadedZincRoof",.002,l-.002,14.91,14.995,.035);
 }
}
