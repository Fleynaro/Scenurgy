import type {Survey,XYZ,Ink} from "../../../../../../construction/observed-model";

/** Independently surveyed from opposing public directions. No photographs are
 * embedded. Open whorls leave space between the lower, sunlit limbs. */
export const scCourtPines = [
 {at:[31.03,-272.14],height:6.04,radius:1.55,seed:137,groundErrorM:.6},
 {at:[29.71,-265.65],height:6.42,radius:1.64,seed:509,groundErrorM:.8},
] as const;
const tint:readonly Ink[]=["canopyCool","canopyOlive","canopyLeafTip","canopyFadedOchre"];
const noise=(k:number)=>{const a=Math.sin(k*93.734+9.724)*41339.721;return a-Math.floor(a);};
export function drawScCourtPines(s:Survey) {
 for(const {at:[x,z],height:h,radius:R,seed} of scCourtPines){
  const key="sc.court2047304150.pine"+seed,far=s.lod==="far",near=s.lod==="near",layers=far?4:near?8:6;
  s.rod(key+".trunk","observedConiferTrunk","bark",[x,0,z],[x+.06,h-.15,z-.07],far?.11:.13,.035,far?4:near?8:6);
  for(let j=0;j<layers;j++){const f=j/(layers-1),anchor=h*(.23+.72*f),spread=R*(1-.82*f)*(.88+.17*Math.sin(Math.PI*f)),n=far?5:near?9:7;
   for(let k=0;k<n;k++){const a=2*Math.PI*(k/n+j*.087+.04*(noise(seed+j*31+k)-.5)),ux=Math.cos(a),uz=Math.sin(a),reach=spread*(.88+.20*noise(seed+k*17+j*7)),thick=reach*(near?.31:.37);
    const pt=(rr:number,sw:number,y:number):XYZ=>[x+ux*reach*rr-uz*thick*sw,y,z+uz*reach*rr+ux*thick*sw];
    const y0=anchor-.10*h/layers,base=pt(.03,0,y0),back=pt(.22,0,y0+.20),mid=pt(.60,0,y0+.02),tip=pt(1,0,y0+.05+.07*noise(seed+j+k*2)),
     a1=pt(.49,-1,y0-.13),b1=pt(.54,1,y0-.14),a2=pt(.84,-.43,y0-.14),b2=pt(.87,.41,y0-.12),
     ink=tint[(j+k+seed)%3]!,lit=tint[(j+k+1)%3]!;
    s.tri(key+".needles","layeredConiferBough",ink,base,a1,back,[0,1,0]);s.tri(key+".needles","layeredConiferBough",ink,back,b1,base,[0,1,0]);
    s.tri(key+".needles","layeredConiferBough",lit,back,a1,mid,[0,1,0]);s.tri(key+".needles","layeredConiferBough",ink,back,mid,b1,[0,1,0]);
    s.quad(key+".tips","pineBranchTips",ink,a1,a2,tip,mid,[0,1,0]);s.quad(key+".tips","pineBranchTips",lit,mid,tip,b2,b1,[0,1,0]);
    if(!far){s.tri(key+".underside","coniferBranchShadow","canopyCool",base,b1,tip,[0,-1,0]);s.tri(key+".underside","coniferBranchShadow","canopyOlive",base,tip,a1,[0,-1,0]);}
    if(near&&j<5&&k%2===0)s.rod(key+".bough","coniferBranch","bark",pt(.01,0,anchor-.32),pt(.58,0,y0-.025),.029,.012,4);
   }
  }
  s.rod(key+".leader","winterNeedles","canopyOlive",[x+.06,h-.53,z-.07],[x+.05,h,z-.04],.085,.009,5);
 }
}
