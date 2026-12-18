import {Survey,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {slide,bar,y0} from "./equipment";
/** These are the visible public fixtures of a second, physically distinct site.
 * Their anchors fit several bearings rather than being regularized to an invented layout.
 * The short carousel and the seesaw must not be conflated into a generic sandbox. */
export function drawWestFixtures(s:Survey){
 const owner="nw.play.s209586";slide(s,owner+".slide",[-173.86,-31.88],[-175.35,-32.18],1.28);
 const x=-181.56,z=-30.65,id=owner+".carousel",r=1.03,N=s.lod==="near"?18:s.lod==="mid"?12:8;
 const P=(rad:number,t:number,y:number):XYZ=>[x+rad*Math.cos(t),y,z+rad*Math.sin(t)];
 // Low red/blue rotating platform on one central pedestal; no embedded photography or moving actors.
 bar(s,id+".pedestal","carouselPivot","darkBlue",[x,y0,z],[x,.315,z],.18);
 for(let i=0;i<N;i++){const a=i/N*2*Math.PI,b=(i+1)/N*2*Math.PI,ink=(i%2===0?"red":"blue");
  s.tri(id+".deck","carouselDeck",ink,[x,.286,z],P(r,a,.286),P(r,b,.286),[0,1,0]);
  s.quad(id+".edge","carouselRim","red",P(r,b,.22),P(r,a,.22),P(r,a,.286),P(r,b,.286),[Math.cos((a+b)/2),0,Math.sin((a+b)/2)]);}
 for(let i=0;i<4;i++){const a=i*Math.PI/2+.24,b=a+.66;for(const t of [a,b])bar(s,id+".handrailPost","carouselRail","blue",P(.79,t,.29),P(.79,t,.84),.035);
  bar(s,id+".curvedHandle","carouselRail","blue",P(.79,a,.84),P(.79,b,.84),.032);
  if(s.lod!=="far")bar(s,id+".innerRail","carouselSeatBack","red",P(.79,a,.55),P(.79,b,.55),.038);
 }
 const k=owner+".seesaw",c:XZ=[-174.49,-30.25],ax:XZ=[.96,-.28],normal:XZ=[.28,.96];
 const V=(t:number,n:number,h:number):XYZ=>[c[0]+ax[0]*t+normal[0]*n,h,c[1]+ax[1]*t+normal[1]*n];
 for(const d of [-.21,.21])bar(s,k+".blueStand","seesawPivot","blue",V(0,d,y0),V(0,d,.51),.068);
 bar(s,k+".axle","seesawPivot","blue",V(0,-.28,.47),V(0,.28,.47),.061);
 s.box(k+".beam","seesawBalanceBeam","creamSlat",V(0,0,.535),ax,normal,2.93,.115,.15);
 for(const sign of [-1,1]){s.box(k+".seat","seesawSeat","red",V(sign*1.28,0,.612),ax,normal,.38,.07,.29);
  for(const d of [-.115,.115])bar(s,k+".handles","seesawHandle","red",V(sign*.96,d,.59),V(sign*.96,d,.87),.022);
  bar(s,k+".handleCross","seesawHandle","red",V(sign*.96,-.13,.87),V(sign*.96,.13,.87),.024);}
 const w=owner+".timberRack",rx=-168.71,rz=-37.19;
 const W=(u:number,v:number,h:number):XYZ=>[rx+u,h,rz+v];
 for(const u of [-.90,.90])for(const v of [-.55,.55])s.box(w+".post","playRackTimber","shopWalnut",W(u,v,1.12),[1,0],[0,1],.11,2.07,.11);
 for(const v of [-.55,.55])s.box(w+".longHeader","playRackTimber","shopWalnut",W(0,v,2.10),[1,0],[0,1],1.92,.14,.12);
 for(const u of [-.9,.9])s.box(w+".shortHeader","playRackTimber","shopWalnut",W(u,0,2.095),[1,0],[0,1],.12,.14,1.13);
 const steps=s.lod==="far"?3:6;for(let i=0;i<steps;i++){const h=.38+i*(1.54/(steps-1));bar(s,w+".rung","playRackRung","blue",W(.9,-.50,h),W(.9,.50,h),.024);}
 if(s.lod!=="far")for(let i=0;i<5;i++){const u=-.66+i*.33;bar(s,w+".topTraverse","playRackRung","shopWalnut",W(u,-.50,2.11),W(u,.5,2.11),.033);}
}

