import { Survey, observedCard, type Ink, type XYZ, type XZ } from "../construction/observed-model";
export type SignKind="crossing"|"no-stopping"|"priority"|"parking"|"hump"|"hump-board"|"children-warning";
/** Complete native sign unit. Local bearing is clockwise from geographic north towards
 * the visible face; the pole base is never inferred from this bearing or from traffic flow. */
export function roadSign(d:Survey,id:string,kind:SignKind,x:number,z:number,yaw:number,withPost=true,atHeight?:number,space:"survey"|"standalone"="survey"){
  const k=yaw*Math.PI/180,n:XZ=[Math.sin(k),Math.cos(k)],t:XZ=space==="survey"?[-Math.cos(k),Math.sin(k)]:[Math.cos(k),-Math.sin(k)];
  const p=(u:number,y:number,offset=0):XYZ=>[x+t[0]*u+n[0]*offset,y,z+t[1]*u+n[1]*offset];
  const h=atHeight??(kind==="no-stopping"?3.35:2.86),norm:XYZ=[n[0],0,n[1]];
  if(withPost){
    d.rod(id+".post","signPost","zinc",p(0,0,-.053),p(0,h+.16,-.053),.035);
    if(d.lod==="near")d.rod(id+".sleeve","postSleeve","zinc",p(0,.01,-.053),p(0,.32,-.053),.05);
  }
  const quad=(suffix:string,ink:Ink,u:number,v:number,w:number,b:number,q:number)=>
    d.quad(id+"."+suffix,"signGraphic",ink,p(u-w/2,h+v-b/2,q),p(u+w/2,h+v-b/2,q),p(u+w/2,h+v+b/2,q),p(u-w/2,h+v+b/2,q),norm);
  const tri=(suffix:string,ink:Ink,a:XZ,b:XZ,c:XZ,dep:number)=>
    d.tri(id+"."+suffix,"signGraphic",ink,p(a[0],h+a[1],dep),p(b[0],h+b[1],dep),p(c[0],h+c[1],dep),norm);
  const stroke=(suffix:string,ink:Ink,a:XZ,b:XZ,g:number,dep:number)=>{
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]);const ou=-(b[1]-a[1])*g/(2*l),ov=(b[0]-a[0])*g/(2*l);
    d.quad(id+"."+suffix,"signGraphic",ink,p(a[0]+ou,h+a[1]+ov,dep),p(b[0]+ou,h+b[1]+ov,dep),
      p(b[0]-ou,h+b[1]-ov,dep),p(a[0]-ou,h+a[1]-ov,dep),norm);};
  const disc=(suffix:string,ink:Ink,u:number,v:number,r:number,dep:number)=>{
    const count=d.lod==="near"?32:d.lod==="mid"?20:12;
    for(let i=0;i<count;i++){const a=i*2*Math.PI/count,b=(i+1)*2*Math.PI/count;
      tri(suffix,ink,[u,v],[u+r*Math.cos(a),v+r*Math.sin(a)],[u+r*Math.cos(b),v+r*Math.sin(b)],dep);}
  };
  if(kind==="crossing"){
    d.box(id+".plate","signPlate","yellow",p(0,h),t,n,.84,.84,.038);
    quad("field","blue",0,0,.62,.62,.021);tri("triangle","white",[-.285,-.224],[0,.246],[.285,-.224],.024);
    if(d.lod!=="far"){
      for(let i=0;i<4;i++)stroke("stripe."+i,"black",[-.18+i*.105,-.18],[-.225+i*.105,-.218],.045,.027);
      disc("head","black",-.025,.137,.031,.028);
      stroke("torso","black",[-.021,.096],[.016,-.024],.05,.029);
      stroke("leftLeg","black",[.012,-.012],[-.079,-.139],.037,.030);
      stroke("rightLeg","black",[.012,-.015],[.128,-.104],.037,.030);
      stroke("arm","black",[-.008,.070],[-.110,-.008],.031,.030);
    }
  }else if(kind==="no-stopping"){
    disc("rear","zinc",0,0,.347,-.018);disc("rim","red",0,0,.342,.011);disc("field","blue",0,0,.29,.014);
    stroke("cross-a","red",[-.203,-.203],[.203,.203],.053,.017);stroke("cross-b","red",[-.203,.203],[.203,-.203],.053,.018);
  }else if(kind==="priority"){
    for(const [suffix,ink,r,q] of [["base","white",.46,.01],["rim","black",.412,.012],["white","white",.395,.015],["field","yellow",.31,.018]] as const){
      tri(suffix,ink,[-r,0],[0,r],[r,0],q);tri(suffix,ink,[-r,0],[r,0],[0,-r],q);}
  }else if(kind==="hump-board"){
    d.box(id+".plate","signPlate","blue",p(0,h),t,n,.635,.635,.036);
    tri("triangle","white",[-.254,-.206],[0,.245],[.254,-.206],.020);
    // Blue raised-feature board uses a solid hump under a white triangle,
    // unlike the separate red triangular advance warning.
    for(let i=0;i<8;i++){
      const at=(j:number):XZ=>[.149*Math.cos(j*Math.PI/8),-.164+.126*Math.sin(j*Math.PI/8)];
      tri("humpSilhouette","black",[0,-.164],at(i),at(i+1),.023);
    }
  }else if(kind==="children-warning"){
    d.box(id+".plate","signPlate","yellow",p(0,h),t,n,.80,.80,.039);
    tri("rim","red",[-.338,-.259],[.338,-.259],[0,.33],.023);
    tri("inset","white",[-.258,-.20],[.258,-.20],[0,.24],.026);
    // The two generic pedestrian figures are hand-drawn silhouettes, not
    // text inferred from a particular nearby building or a source photo.
    for(const [i,u] of [-.085,.085].entries()){
      const q=i===0?.114:.067,b=i===0?-.009:-.047,k="figure."+i;
      disc(k+".head","black",u,q,.028,.030);
      stroke(k+".body","black",[u,q-.034],[u-.007,b],.044,.032);
      stroke(k+".arm","black",[u-.028,b+.04],[u+.076,b-.013],.025,.034);
      stroke(k+".leg1","black",[u-.005,b],[u-.063,-.17],.036,.035);
      stroke(k+".leg2","black",[u-.005,b],[u+.054,-.159],.033,.035);
    }
  }else if(kind==="hump"){
    tri("rim","red",[-.32,-.22],[.32,-.22],[0,.32],.022);tri("field","white",[-.262,-.182],[.262,-.182],[0,.262],.024);
    stroke("road","black",[-.206,-.125],[.206,-.125],.024,.028);tri("crest","black",[-.142,-.124],[.136,-.124],[0,.005],.029);
  }else{
    d.box(id+".plate","signPlate","blue",p(0,h),t,n,.62,.77,.033);
    quad("P-stem","white",-.09,0,.078,.46,.019);
    stroke("P-top","white",[-.09,.191],[.083,.191],.075,.02);
    stroke("P-round1","white",[.071,.19],[.138,.143],.070,.02);
    stroke("P-round2","white",[.138,.143],[.138,.055],.070,.02);
    stroke("P-round3","white",[.138,.055],[.066,.015],.070,.02);
    stroke("P-mid","white",[.066,.015],[-.09,.015],.070,.02);
  }
}
export const signCards=(["crossing","no-stopping","parking","priority","hump"] as const).map(kind=>
  observedCard("ru-sign-"+kind,({crossing:"Пешеходный переход", "no-stopping":"Остановка запрещена",parking:"Парковка",priority:"Главная дорога",hump:"Неровность"})[kind],"Общие / Дорожные знаки",
    "Общая модель знака нового пака: геометрия, щит и рисунок без фотографий.",lod=>{const d=new Survey(lod);roadSign(d,"sign",kind,0,0,0,true,undefined,"standalone");return d.model();}));

