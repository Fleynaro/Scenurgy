import type {Ink,LOD} from "../../../../../construction/observed-model";

/** Projected street elevations of the corner building on Kamskaya. Uses only
 * the independently verified skin, not an entrance model or interior.
 * The outer face is supplied by its source polygon. The service returns how
 * many display/residential panes were emitted for asset inspection. */
type Strip=(tag:string,ink:Ink,start:number,end:number,bottom:number,top:number,offset?:number)=>void;
export function nearSideElevation(
  strip:Strip,len:number,height:number,finish:"russet"|"chalk"|"glass2",lod:Exclude<LOD,"far">,
):number {
  if(len<.56||height<6)return 0;
  let glazing=0;
  // All three public views show a much heavier ground floor; do not extend
  // upper brickwork to the pavement or add door/shops from a guessed grid.
  const plinth=3.60;
  strip("observedStoneStorey","darkBrick",0,len,0,plinth,.026);
  strip("observedVergedCornice","shopCharcoal",0,len,plinth-.12,plinth+.16,.087);
  const glazingFace=finish==="glass2",lightFace=finish==="chalk";
  const jamb=glazingFace?.10:.27;
  if(len>2.65){
    const shops=Math.max(1,Math.floor(len/3.05)),pitch=len/shops;
    for(let b=0;b<shops;b++){
      const left=pitch*b+pitch*.13,right=pitch*(b+1)-pitch*.13;
      strip("observedDisplaySurround","shopCharcoal",left-.075,right+.075,.48,plinth-.31,.043);
      strip("observedDisplayGlazing","smokeGlass",left,right,.60,plinth-.43,.051);
      strip("observedDisplayTransom","shopCharcoal",left,right,2.52,2.60,.060);
      if(lod==="near"){
        const x=left+(right-left)*.52;
        strip("observedDisplayMullion","shopCharcoal",x-.032,x+.032,.6,plinth-.43,.064);
        strip("observedDisplaySill","sill",left-.06,right+.06,.47,.52,.082);
      }
      glazing++;
    }
  }
  if(len<1.38)return glazing;
  const floors=Math.max(1,Math.round((height-plinth)/3.03)),rh=(height-plinth)/floors;
  const bays=Math.max(1,Math.round(len/(glazingFace?2.54:3.12))),span=len/bays;
  for(let b=0;b<bays;b++){
    const a=span*b,c=a+span/2,z=span*(b+1);
    // Glazed loggias read as broad strips. The ordinary brick/white piers
    // are not painted glass: narrow openings are in vertical inset dark frames.
    const broad=glazingFace||(!lightFace&&bays>2&&b%4===2);
    const gap=Math.min(span*.24,broad?jamb:.51),left=a+gap,right=z-gap;
    if(right-left<.23)continue;
    strip("observedVerticalReveal","shopCharcoal",left-.08,right+.08,plinth+.20,height-.14,.031);
    for(let j=0;j<floors;j++){
      const base=plinth+j*rh,lo=base+(broad?.12:.66),hi=base+rh-(broad?.13:.49);
      const ink:Ink=broad&&j%6===4?"skyGlass":"smokeGlass";
      strip("observedBayInfill",ink,left,right,lo,hi,.045);
      if(lod==="near"){
        if(broad||right-left>1.68)strip("observedBayMullion","shopCharcoal",c-.029,c+.029,lo,hi,.064);
        if(broad)strip("observedMidrail","shopCharcoal",left,right,lo+rh*.37,lo+rh*.37+.042,.066);
      }
      if(broad||j%3===0)strip("observedSillReturn",lightFace?"chalk":"shopCharcoal",left-.075,right+.075,hi,Math.min(height,hi+.09),.078);
      glazing++;
    }
  }
  return glazing;
}
