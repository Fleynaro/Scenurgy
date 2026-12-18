import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import evidence from "./observed-court-source.json";

type Fixture=(typeof evidence.fixtures)[number];
const prefix="kondratovo.mulyanka.eastResidential.kufoninaPublicCourt";

/**
 * These are visual approximations of the two slatted seats, bins, olive
 * fitness pieces, wood/metal slide and swing rack seen from opposite public
 * approaches. The positions are local panorama estimates, not a survey.
 * Surface carve-out and footprint checks are baked against the surveyed paths.
 */
export function drawObservedPublicCourt(s:Survey,cell?:string):void {
 for(const fixture of evidence.fixtures) {
  const x=fixture.at[0]!,z=fixture.at[1]!;
  if(cell!==undefined&&cell!==`x${Math.floor(x/96)}-z${Math.floor(z/96)}`)continue;
  drawFixture(s,fixture,x,z);
 }
}

function drawFixture(s:Survey,fixture:Fixture,e:number,n:number) {
 const id=prefix+"."+fixture.id;
 const a=fixture.bearing*Math.PI/180,u:XZ=[Math.cos(a),Math.sin(a)],v:XZ=[-u[1],u[0]];
 const point=(x:number,y:number,z:number):XYZ=>[e+u[0]*x+v[0]*z,y+.026,n+u[1]*x+v[1]*z];
 const box=(name:string,kind:string,ink:Parameters<Survey["box"]>[2],x:number,y:number,z:number,w:number,h:number,d:number)=>
  s.box(id+"."+name,kind,ink,point(x,y,z),u,v,w,h,d);
 const rod=(name:string,kind:string,ink:Parameters<Survey["rod"]>[2],a:XYZ,b:XYZ,r:number,t=r)=>
  s.rod(id+"."+name,kind,ink,point(...a),point(...b),r,t,s.lod==="near"?7:5);

 if(fixture.type==="bench") {
  const kind="observedParkBench";
  box("seat",kind,"observedLarch",0,.44,0,1.78,.075,.36);
  box("back",kind,"observedLarch",0,.703,-.182,1.78,.225,.046);
  for(const x of [-.67,.67]){
   box("leg",kind,"shopCharcoal",x,.22,0,.07,.44,.28);
   box("upright",kind,"shopCharcoal",x,.65,-.18,.047,.35,.052);
  }
  if(s.lod==="near") {
   for(const z of [-.11,0,.11])box("seatSlat",kind,"observedLarchPale",0,.48,z,1.73,.014,.078);
   for(const h of [.652,.744])box("backSlat",kind,"observedLarchPale",0,h,-.153,1.73,.075,.018);
  }
 } else if(fixture.type==="bin") {
  rod("body","observedParkBin","shopCharcoal",[0,0,0],[0,.58,0],.18,.202);
  rod("rim","observedParkBin","weatheredAnthraciteRoof",[0,.57,0],[0,.615,0],.206,.206);
  rod("inset","observedParkBin","shopCharcoal",[0,.59,0],[0,.6,0],.157,.157);
 } else if(fixture.type==="cycle"||fixture.type==="stepper") {
  const kind="observedPublicOutdoorFitness";
  const color="faceGreen";
  box("foot",kind,"shopCharcoal",0,.039,0,.41,.078,.37);
  rod("column",kind,color,[0,.065,0],[0,1.12,0],.069,.055);
  const x=fixture.type==="stepper"?.31:.23;
  rod("crossbar",kind,color,[-x,1.11,0],[x,1.11,0],.032);
  if(fixture.type==="cycle") {
   rod("frame",kind,color,[0,.39,0],[0,.68,-.34],.048);
   box("saddle",kind,"shopCharcoal",0,.69,-.34,.235,.055,.31);
  }
  for(const side of [-1,1]){
   const z=fixture.type==="stepper"?.24:(side===1?.125:-.125);
   rod("pedalArm",kind,color,[side*.067,.41,0],[side*x,.217,z],.033);
   box("pedal",kind,"shopCharcoal",side*x,.231,z,.195,.053,.27);
  }
 } else if(fixture.type==="swing") {
  const kind="observedPublicSwing";
  for(const x of [-2.16,2.16]) {
   for(const d of [-1,1])rod("leg",kind,"weatheredAnthraciteRoof",[x,0,d*1.04],[x,2.32,0],.042,.035);
  }
  rod("topRail",kind,"weatheredAnthraciteRoof",[-2.2,2.32,0],[2.2,2.32,0],.042);
  for(const x of [-.91,.91]){
   for(const d of [-1,1])rod("hanger",kind,"shopCharcoal",[x+d*.185,2.28,0],[x+d*.185,.56,.05],.0155);
   box("seat",kind,"observedLarch",x,.545,.05,.43,.045,.244);
  }
 } else if(fixture.type==="slide") {
  const kind="observedPublicSlide";
  for(const x of [-1.22,-.48])for(const z of [-.39,.39]) {
   box("support",kind,"observedLarch",x,.91,z,.093,1.82,.094);
  }
  box("deck",kind,"observedLarch",-.85,1.25,0,.9,.09,.87);
  box("shortGuard",kind,"observedLarchPale",-.85,1.567,-.428,.69,.32,.052);
  const x0=-.39,x1=1.44,z=.27;
  const top=s.lod==="near"?[[x0,1.29],[.08,.99],[.9,.37],[x1,.18]]:[[x0,1.29],[x1,.18]];
  for(let i=1;i<top.length;i++){
   const [a,y]=top[i-1]!,[b,Y]=top[i]!;
   s.quad(id+".chute",kind,"fadedZincRoof",point(a!,y!,-z),point(b!,Y!,-z),point(b!,Y!,z),point(a!,y!,z),[.48*u[0],.88,.48*u[1]]);
   for(const d of [-1,1])rod("lip",kind,"fadedZincRoof",[a!,y!+.062,d*z],[b!,Y!+.062,d*z],.033);
  }
  for(const z of [-.37,.37])rod("ladderBeam",kind,"observedLarch",[-1.54,0,z],[-.99,1.28,z],.045);
  for(const t of [.22,.42,.62,.82])box("tread",kind,"observedLarch", -1.54+.55*t,1.28*t,0,.17,.052,.77);
 }
}
