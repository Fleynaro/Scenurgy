import source from "./g2001226617.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import {observedCard,Survey,type XZ,type XYZ} from "../../../../../construction/observed-model";

/** A separate small steep roof below Shosseynaya, not the tall brown house
 * nearer the camera in the southwest panorama. Keep every archived corner. */
const r=source.parts[0]!.polys[0]!.rings[0]!,eave=1.14,top=5;
const p=(i:number,h=eave):XYZ=>[r[i]![0]!/100,h,r[i]![1]!/100];
const ridge=(i:number,j:number):XYZ=>[(p(i)[0]+p(j)[0])/2,top,(p(i)[2]+p(j)[2])/2];
const E=ridge(3,0),W=ridge(1,2);
const outward=(i:number,j:number):XYZ=>{const [a,,c]=p(i),[b,,d]=p(j),l=Math.hypot(b-a,d-c);return [(d-c)/l,0,-(b-a)/l];};
const pitched:NonNullable<VerifiedSource["pitched"]>={
 part:source.id,eaveM:eave,triangles:[[p(0),p(1),W],[p(0),W,E],[p(2),p(3),E],[p(2),E,W]],borders:[],
 risers:[{points:[p(1),p(2),W,W],outward:outward(1,2)},{points:[p(3),p(0),E,E],outward:outward(3,0)}],
};
const mix=(a:XYZ,b:XYZ,t:number):XYZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const heading="Кондратово — дом с крутой кровлей на Шоссейной",description="Низкая посадка двускатной крыши, фальцы, кирпичная труба и видимая часть штакетника.";
const building=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading,category:"Дома",description,
 witnesses:["1408446662_648891891_23_1758789318","1408449310_648889881_23_1758789323","1408444061_648893644_23_1758789310"],
 mainInk:"shopWalnut",base:"bark",roof:"weatheredAnthraciteRoof",gableInk:"shopWalnut",partNamespace:"archiveSouthwestSteep",
 draw(w){
  if(w.edge!==1)return;
  // Only the visible gable trim. The door is screened by the lower addition.
  const l=w.length;
  w.strut("weatheredBargeLeft","bark",.07,eave+.075,l*.5,4.92,.025,.025);
  w.strut("weatheredBargeRight","bark",l*.5,4.92,l-.07,eave+.075,.025,.025);
 },
});

/** Visible front boundary from the calibrated nearest station, inset 1.9 m
 * relative to the projected photo line to clear the wider archive street mesh.
 * This is a conservative public view reconstruction, not a property survey. */
export const steepRoofFrontFence:readonly XZ[]=[[363.6985,1048.9225],[366.1085,1050.3025],[368.2785,1051.3025]];
function place(s:Survey,center=false){
 const facts=building.place(s,"panorama",center),tag="archiveSouthwestSteep."+source.id;
 const dx=center?(Math.min(...r.map(x=>x[0]!))+Math.max(...r.map(x=>x[0]!)))/200:0;
 const dz=center?(Math.min(...r.map(x=>x[1]!))+Math.max(...r.map(x=>x[1]!)))/200:0;
 const v=(p:XYZ):XYZ=>[p[0]-dx,p[1],p[2]-dz];
 const roof=(u:number,t:number)=>mix(mix(p(2),p(3),u),mix(W,E,u),t);
 const roofTop=(u:number,t:number):XYZ=>{const [x,y,z]=roof(u,t);return [x,y+.016,z];};
 if(s.lod!=="far"){
  // Standing folds on the nearest roof plane. Two triangles per strip, no
  // duplicate roof layer or bars long enough to cross the ridge.
  const count=s.lod==="near"?11:6;
  for(let i=1;i<=count;i++){
   const u=i/(count+1),w=.0025;
   s.quad(tag+".standingFold"+i,"metalRoofFold","fadedZincRoof",v(roofTop(u-w,.018)),v(roofTop(u+w,.018)),v(roofTop(u+w,.985)),v(roofTop(u-w,.985)),[0,1,0]);
  }
 }
 const stack=roof(.56,.59),stackBase=stack[1]-.20,stackCap=4.96;
 const mx=E[0]-W[0],mz=E[2]-W[2],m=Math.hypot(mx,mz),axis:XZ=[mx/m,mz/m],across:XZ=[-axis[1],axis[0]];
 s.box(tag+".observedBrickStack","brickRoofStack","rust",v([stack[0],(stackBase+stackCap)/2,stack[2]]),axis,across,.47,stackCap-stackBase,.52);
 if(s.lod!=="far")s.box(tag+".smallStackCap","brickStackCap","russet",v([stack[0],4.937,stack[2]]),axis,across,.50,.045,.55);
 const tall=.98;
 for(const [i,[x,z]] of steepRoofFrontFence.entries()){
  const a=steepRoofFrontFence[i-1];
  if(s.lod!=="far")s.box(tag+".frontBoards.post"+i,"observedFrontFencePost","bark",v([x,tall*.56,z]),[1,0],[0,1],.094,tall+.1,.094);
  if(!a)continue;
  const l=Math.hypot(x-a[0],z-a[1]),u:XZ=[(x-a[0])/l,(z-a[1])/l],n:XZ=[-u[1],u[0]],base=(d:number,y:number):XYZ=>v([a[0]+u[0]*d,y,a[1]+u[1]*d]);
  if(s.lod==="far")s.box(tag+".frontBoards.span"+i,"observedFrontFence","bark",base(l/2,tall*.53),u,n,l,.88*tall,.055);
  else{
   s.box(tag+".frontBoards.rail"+i,"observedFenceRail","bark",base(l/2,.67),u,n,l,.076,.057);
   if(s.lod==="near")s.box(tag+".frontBoards.bottomRail"+i,"observedFenceRail","bark",base(l/2,.32),u,n,l,.071,.056);
   // Rather than box each board, the old thin vertical pieces are two outward
   // panels. Enough separation to see through the fence at street level.
   const count=Math.ceil(l/(s.lod==="near"?.141:.23));
   for(let j=0;j<count;j++){
    const d=(j+.5)*l/count,bw=(l/count)*.79,h=tall+(j%4-2)*.012, ink=j%3?"bark":"shutterJoint";
    const F=(d:number,y:number,e:number):XYZ=>{const [x,y0,z]=base(d,y);return [x+n[0]*e,y0,z+n[1]*e];};
    for(const k of [-1,1])s.quad(tag+".frontBoards.slat"+i+"."+j+"."+k,"observedFenceSlat",ink,F(d-bw/2,.09,k*.016),F(d+bw/2,.09,k*.016),F(d+bw/2,h,k*.016),F(d-bw/2,h,k*.016),[k*n[0],0,k*n[1]]);
   }
  }
 }
 return facts;
}
export const shosseynayaSteepRoofFrontage={place,card:observedCard("perm-kondratovo-"+source.id,heading,"Пермь / Кондратово / Дома",description,lod=>{
 const s=new Survey(lod);return s.model(place(s,true));
})};
