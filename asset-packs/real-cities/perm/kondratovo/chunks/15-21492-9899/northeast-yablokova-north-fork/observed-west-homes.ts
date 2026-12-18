import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";

type WindowSet=Readonly<Record<number,readonly number[]>>;
type PhotoHome={
 wall:Ink;gable:Ink;roof:Ink;plinth:Ink;frontGable:number;rise:number;
 windows:WindowSet;attic:readonly number[];stationIds:readonly string[];
 partId?:string;
 blueCarvedOn?:readonly number[];
 timberZigzagOn?:readonly number[];
 hipInset?:number;
 chimney?:{ridgeFraction:number;height:number};
 bays?:{side:number;centers:readonly number[];width:number;height:number};
 paintedFront?:{side:number;start:number;end:number;ink:Ink};
};
/**
 * Street-visible walls only. Fractions place recognizable windows along the
 * unchanged archive wall. Camera bearings and parallax identify gable edges,
 * while their rises above the 3m archive eave are judged from the panoramas.
 * Back faces are kept solid, and no interiors/entries are inferred.
 */
const profiles:Readonly<Record<string,PhotoHome>>={
 "1579914113":{wall:"shopWalnut",gable:"shopWalnut",roof:"weatheredAnthraciteRoof",plinth:"bark",
  frontGable:2,rise:1.15,hipInset:.24,windows:{1:[.17,.39,.61,.83]},attic:[],timberZigzagOn:[1],
  chimney:{ridgeFraction:.43,height:.38},stationIds:["1408529793"]},
 "1579813053":{partId:"1579913083",wall:"pale",gable:"pale",roof:"weatheredAnthraciteRoof",plinth:"panelConcrete",
  frontGable:0,rise:1.55,hipInset:.28,windows:{2:[.51],3:[.17,.40,.65,.82]},attic:[],
  stationIds:["1408529793","1408527025"]},
 "1579891743":{partId:"1579914513",wall:"shopWalnut",gable:"shopWalnut",roof:"brownSlateRoof",plinth:"umber",
  frontGable:2,rise:1.28,hipInset:.22,windows:{0:[.29,.58],1:[.18,.39,.60,.81]},attic:[],blueCarvedOn:[1],
  stationIds:["1408524090","1408527025"]},
 "1579914563":{wall:"russet",gable:"russet",roof:"brownSlateRoof",plinth:"panelConcrete",
  frontGable:1,rise:2.55,windows:{1:[.26,.66],0:[.38,.69]},attic:[1],
  stationIds:["1408524090","1408525104"]},
 "1579912713":{wall:"shopWalnut",gable:"shopWalnut",roof:"agedBrownRibbedMetal",plinth:"umber",
  frontGable:1,rise:1.75,windows:{1:[.24,.49,.73],2:[.51,.76]},attic:[],
  chimney:{ridgeFraction:.44,height:.46},stationIds:["1408528898","1408529835"]},
 "3435838885":{wall:"creamSlat",gable:"creamSlat",roof:"brownSlateRoof",plinth:"panelConcrete",
  frontGable:3,rise:.95,hipInset:.27,windows:{},attic:[],bays:{side:0,centers:[.46,.70],width:2.55,height:2.24},
  stationIds:["1408527604","1408526399"]},
 "1579912773":{wall:"observedLarch",gable:"shopWalnut",roof:"fadedZincRoof",plinth:"sill",
  frontGable:0,rise:2.0,windows:{0:[.65,.83]},attic:[],paintedFront:{side:0,start:.55,end:.96,ink:"chalk"},
  stationIds:["1408528898","1408527604","1408529835"]},
 "1579912453":{wall:"shopWalnut",gable:"shopWalnut",roof:"brownSlateRoof",plinth:"umber",
  frontGable:2,rise:1.9,windows:{2:[.20,.46,.74]},attic:[2],stationIds:["1408526399","1408525104"]},
 "1579912953":{wall:"chalk",gable:"observedLarch",roof:"weatheredAnthraciteRoof",plinth:"sill",
  frontGable:1,rise:2.35,windows:{0:[.22,.49,.75],1:[.30,.64],3:[.29,.62]},attic:[1,3],stationIds:["1408525104","1408524090"]},
 "1579913053":{wall:"rust",gable:"rust",roof:"agedBrownRibbedMetal",plinth:"panelConcrete",
  frontGable:2,rise:2.2,windows:{1:[.21],2:[.28,.61],3:[.75]},attic:[2],stationIds:["1408525104","1408524090"]},
};
export const westHouseReview=(id:string)=>profiles[id];
const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
function normalUp(a:XYZ,b:XYZ,c:XYZ):XYZ{
 const u:XYZ=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v:XYZ=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
 const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
 const l=Math.hypot(x,y,z),sign=y<0?-1:1;
 return [sign*x/l,sign*y/l,sign*z/l];
}
export function drawWestObservedHome(s:Survey,id:string,key:string,corners:readonly XZ[],eave:number):boolean{
 const p=profiles[id];if(!p||corners.length!==4)return false;
 const xyz=(v:XZ,h:number):XYZ=>[v[0],h,v[1]];
 const g=p.frontGable,opposite=(g+2)%4,a=corners[g]!,b=corners[(g+1)%4]!,c=corners[(g+2)%4]!,d=corners[(g+3)%4]!;
 const lerp=(a0:XZ,b0:XZ,t:number):XZ=>[a0[0]+(b0[0]-a0[0])*t,a0[1]+(b0[1]-a0[1])*t];
 const blend=p.hipInset??0, g0=mid(a,b),g1=mid(c,d);
 const top=eave+p.rise, r0=xyz(lerp(g0,g1,blend),top), r1=xyz(lerp(g1,g0,blend),top);
 const roofTag=p.hipInset?"observedHipRoof":"observedGableRoof";
 const a3=xyz(a,eave),b3=xyz(b,eave),c3=xyz(c,eave),d3=xyz(d,eave);
 s.quad(key+".westRoof.a",roofTag,p.roof,a3,d3,r1,r0,normalUp(a3,d3,r1));
 s.quad(key+".westRoof.b",roofTag,p.roof,b3,c3,r1,r0,normalUp(b3,c3,r1));
 if(p.chimney&&s.baseFacadeLod!=="far"){
  const stake=lerp(g0,g1,p.chimney.ridgeFraction),du: XZ=[g1[0]-g0[0],g1[1]-g0[1]];
  const length=Math.hypot(...du),u:XZ=[du[0]/length,du[1]/length];
  // Sits 25 cm below the approximate ridge, so the stack penetrates both
  // slopes rather than floating. Approximate relative position in both views.
  s.box(key+".chimney","observedBrickChimney","russet",xyz(stake,top+(p.chimney.height-.25)/2),
   u,[-u[1],u[0]],.40,p.chimney.height+.25,.32);
 }
 const winding=Math.sign(corners.reduce((sum,v,j)=>{const w=corners[(j+1)%4]!;return sum+v[0]*w[1]-v[1]*w[0];},0));
 for(const [side,v] of corners.entries()){
  const w=corners[(side+1)%4]!,dx=w[0]-v[0],dz=w[1]-v[1],len=Math.hypot(dx,dz);
  if(len<.01)throw Error("Invalid reviewed western house edge "+id);
  const out:XYZ=[winding*dz/len,0,-winding*dx/len],pkey=key+".westFace."+side;
  const point=(u:number,y:number,bias=0):XYZ=>[v[0]+dx*u/len+out[0]*bias,y,v[1]+dz*u/len+out[2]*bias];
  const rect=(name:string,part:string,ink:Ink,lo:number,hi:number,y0:number,y1:number,bias=0)=>
   s.quad(pkey+"."+name,part,ink,point(lo,y0,bias),point(hi,y0,bias),point(hi,y1,bias),point(lo,y1,bias),out);
  const band=id==="1579913053"?.35:.23;
  rect("plinth","observedPlinth",p.plinth,0,len,0,band);
  rect("wall","observedExteriorWall",p.wall,0,len,band,eave);
  if(p.paintedFront?.side===side){
   const fac=p.paintedFront;
   rect("paintedInfill","observedPaintedFront",fac.ink,len*fac.start,len*fac.end,band,eave-.13,.008);
  }
  if(p.timberZigzagOn?.includes(side)&&s.baseFacadeLod!=="far"){
   // Only the photographed street face has a diagonal board band beneath the
   // four openings. It is an assembled board pattern, not a copied image.
   const lo=.65,hi=len-.60,y0=.43,y1=.86;
   rect("timberBandBacking","observedTimberBand","shopWalnut",lo,hi,y0,y1,.010);
   rect("timberBandBottom","observedTimberBandRail","bark",lo,hi,y0,y0+.045,.018);
   rect("timberBandTop","observedTimberBandRail","bark",lo,hi,y1-.045,y1,.018);
   if(s.baseFacadeLod==="near"){
    const bays=8,w0=(hi-lo)/bays;
    for(let i=0;i<bays;i++){
     const a0=lo+i*w0,d0=a0+w0*.5,b0=a0+w0-.07;
     const diagon=(name:string,x0:number,x1:number,h0:number,h1:number)=>{
      s.quad(pkey+".board."+name,"observedDiagonalTimberBoard","bark",
       point(x0,h0,.026),point(x0+.06,h0,.026),point(x1+.06,h1,.026),point(x1,h1,.026),out);
     };
     diagon(i+".up",a0,d0,y0+.043,y1-.045);
     diagon(i+".down",d0,b0,y1-.045,y0+.043);
    }
   }
  }
  if(p.bays?.side===side){
   const bays=p.bays;
   for(const [j,t] of bays.centers.entries()){
    const u=len*t,lo=u-bays.width/2,hi=u+bays.width/2,o="bay"+j;
    rect(o+".trim","observedGarageTrim","shopWalnut",lo-.08,hi+.08,.055,bays.height+.07,.012);
    rect(o+".leaf","observedGarageDoor","agedBrownRibbedMetal",lo,hi,.065,bays.height,.018);
    if(s.baseFacadeLod==="near"){
     for(let row=1;row<=7;row++){
      const y=.065+(bays.height-.065)*row/8;
      rect(o+".rollRib"+row,"observedGarageRib","shopWalnut",lo+.04,hi-.04,y-.009,y+.009,.024);
     }
    }
   }
  }
  if(side===g||side===opposite){
   if(p.hipInset){
    const u=point(0,eave),v0=point(len,eave),ridge=side===g?r0:r1;
    s.tri(pkey+".hip",roofTag,p.roof,u,v0,ridge,normalUp(u,v0,ridge));
   }else
   s.tri(pkey+".gable","observedGableInfilling",p.gable,point(0,eave),point(len,eave),point(len/2,top),out);
  }
  const slots=p.windows[side]??[];
  const furnishings=(label:string,u:number,cy:number,width:number,height:number)=>{
   const lo=u-width/2,hi=u+width/2,y0=cy-height/2,y1=cy+height/2;
   if(s.baseFacadeLod==="far"){rect(label,"observedOpening","glass2",lo,hi,y0,y1,.016);return;}
   if(p.blueCarvedOn?.includes(side)){
    rect(label+".surround","observedBlueCarvedSurround","civicBlue",lo-.17,hi+.17,y0-.14,y1+.12,.013);
    if(s.baseFacadeLod==="near"){
     s.tri(pkey+"."+label+".head","observedBlueCarvedHead","civicBlue",
      point(lo-.21,y1+.09,.018),point(hi+.21,y1+.09,.018),point(u,y1+.31,.018),out);
     rect(label+".blueSill","observedBlueCarvedSill","civicBlue",lo-.22,hi+.22,y0-.14,y0-.075,.052);
     rect(label+".whiteBorder","observedWhiteTrim","frame",lo-.14,hi+.14,y1+.02,y1+.06,.025);
    }
   }
   rect(label+".frame","observedWindowFrame","frame",lo-.085,hi+.085,y0-.075,y1+.075,.022);
   rect(label+".glass","observedOpening","glass2",lo,hi,y0,y1,.028);
   if(s.baseFacadeLod==="near"){
    rect(label+".mullion","observedWindowFrame","frame",u-.023,u+.023,y0,y1,.034);
    if(id!=="1579913053")rect(label+".cross","observedWindowFrame","frame",lo,hi,cy-.024,cy+.024,.035);
    rect(label+".sill","observedWindowSill","sill",lo-.13,hi+.13,y0-.09,y0-.038,.051);
   }
  };
  slots.forEach((f,i)=>furnishings("opening"+i,len*f,1.56,id==="1579913053"?.83:.79,id==="1579912453"?1.24:1.12));
  if(p.attic.includes(side))furnishings("attic",len/2,eave+p.rise*.45,.45,.69);
  if(s.baseFacadeLod!=="far"&&!p.hipInset&&id!=="1579912453"){
   rect("cornice","observedCornice",id==="1579913053"?"frame":"sill",0,len,eave-.12,eave+.025,.02);
  }
 }
 return true;
}
