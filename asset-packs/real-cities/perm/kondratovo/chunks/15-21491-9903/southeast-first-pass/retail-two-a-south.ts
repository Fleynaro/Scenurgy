import {sign,windows,type FrontWall} from "../../../construction/observed-frontage";

export const southTwoAEvidence={
  group:"3095703761",part:"2626850994",mainEdge:1,returnEdge:2,spanM:26.99,
  mainStations:["1408455967_649035932_23_1759225428","1408452764_649035640_23_1759225433"],
  reliefComparison:"1408454393_649035898_23_1691909511",
} as const;

// Street-facing stations and bay limits in metres from the *east* end of
// the intact 26.99 m archive edge, cast back to the same wall plane. 2025
// resolves the five eastern piers and the offset white door frames. The
// other exposure is used for the west side under a shared horizontal band;
// the 2023 frame confirms durable posts without substituting old signage.
const piers=[4.46,7.15,9.74,13.23,17.10,20.23,23.43,26.61] as const;
type Bay={from:number;to:number;leaf?:number;width?:number;opaque?:boolean};
const bays:readonly Bay[]=[
 {from:.036,to:4.46,opaque:true},
 {from:4.46,to:7.15},
 {from:7.15,to:9.74,leaf:8.51,width:.88},
 {from:9.74,to:13.23,leaf:11.54,width:.90},
 {from:13.23,to:17.10,leaf:15.10,width:.94},
 {from:17.10,to:20.23,opaque:true}, // Long opaque lower panel; no invented doorway behind the delivery van.
 {from:20.23,to:23.43,leaf:22.08,width:.96},
 {from:23.43,to:26.61,leaf:25.13,width:.94},
];

function metalFascia(w:FrontWall,stem:string) {
  // Relative stock dimensions are reconstructed from the visible fascia,
  // not roof load or source height measurements. Keep the 4m deck intact.
  w.wall(stem+"BearingCourse","metalFascia","baseGray",0,w.length,3.13,3.75,.034);
  w.solid(stem+"RedCoping","foldedPaintedMetal","red",w.length/2,3.833,w.length-.027,.222,.145);
  w.solid(stem+"LowerFasciaLip","sheetMetalDrip","fadedZincRoof",w.length/2,3.19,w.length-.05,.092,.113);
  if(w.lod!=="far")w.wall(stem+"LowerShadowRebate","metalFasciaJoint","shopCharcoal",.024,w.length-.025,3.11,3.138,.061);
}
function pillar(w:FrontWall,key:string,u:number,width:number){
  // Square steel uprights start at the foot of the physical curtain wall
  // and terminate under its canopy. They do not create an entry or collider.
  w.solid(key,"projectingSteelBayPier","red",u,1.66,width,3.083,.129);
  if(w.lod==="near")w.solid(key+"Foot","metalPierShoe","seamConcrete",u,.126,width+.038,.091,.143);
}
function bay(w:FrontWall,bay:Bay,i:number) {
  const l=bay.from+.103,r=bay.to-.103,k="southBay."+i;
  const lower=.61+(i%3)*.035,head=3.12-(i%2)*.053;
  // Even active displays contain a closed, light metal lower section.
  w.wall(k+".apron","retailCompositeApron",i%3===0?"baseGray":"fadedZincRoof",l,r,.143,lower,.045);
  function glass(key:string,a:number,b:number) {
    if(b-a<.28)return;
    const lights=b-a>1.82?2:1;
    windows(w,k+key,a,b,lower,head,lights,i%3===1?"glass2":"smokeGlass","fadedZincRoof");
    if(w.lod!=="far")w.wall(k+key+".horizontalDivider","shopGlassTransom","fadedZincRoof",
      a,b,2.63,2.674,.080);
    if(w.lod==="near"&&b-a>1.05)w.solid(k+key+".shelfDrip","windowSill","fadedZincRoof",
      (a+b)/2,lower-.026,b-a+.059,.040,.093);
  }
  if(bay.opaque){
    w.wall(k+".closed","opaqueRetailPanel","baseGray",l,r,lower,head,.061);
    if(w.lod!=="far")w.wall(k+".panelJoin","metalPanelJoint","fadedZincRoof",(l+r)/2-.011,(l+r)/2+.011,lower,head,.067);
  }else if(bay.leaf!==undefined){
    const u=bay.leaf,radius=(bay.width??.90)/2,a=u-radius,b=u+radius;
    const label="southDoor."+i;
    // A mapped retail facade leaf has its own silver outline and one light,
    // with broad adjacent panes and a dark fixed transom above it. It is
    // environmental geometry only, not a modeled interior or an access claim.
    glass(".left",l,a-.056);glass(".right",b+.056,r);
    windows(w,label,a,b,.140,2.504,1,"glass2","frame");
    w.wall(label+".fixedHeader","shopGlazedTransom","smokeGlass",a-.025,b+.025,2.55,head,.064);
    w.wall(label+".metalKick","doorKickPlate","fadedZincRoof",a+.01,b-.01,.145,.284,.078);
    if(w.lod!=="far")w.solid(label+".threshold","entranceThreshold","stone",u,.052,radius*2+.16,.088,.154);
    if(w.lod==="near")w.wall(label+".waylight","doorLightCrossbar","frame",a,b,1.472,1.515,.078);
  }else glass(".panel",l,r);
  if(w.lod==="near"){
    // Narrow cladding folds stop at openings; this does not texture or
    // recreate any shadows from the survey photograph.
    const u=(l+r)/2;
    if(bay.leaf===undefined||Math.abs(bay.leaf-u)>.60)w.wall(k+".apronFold","metalPanelJoint","baseGray",u-.010,u+.010,.168,lower-.020,.053);
  }
}

/** Real south elevation at a different source edge from the Suvorova row.
 * Returns true only for the two witness-matched planes, so no southern
 * features get copied into an adjacent, externally unseen elevation. */
export function drawSouthTwoA(w:FrontWall):boolean{
  if(w.part!==southTwoAEvidence.part)return false;
  if(w.edge===southTwoAEvidence.returnEdge){
    metalFascia(w,"southReturn");
    w.wall("southReturnMetalSkin","enameledCompositePanel","baseGray",0,w.length,.47,3.10,.032);
    for(const [i,u] of [1.18,5.75].entries())pillar(w,"southReturnPier."+i,u,.126);
    if(w.lod!=="far")for(const [i,u] of [2.83,4.24,6.69].entries())
      w.wall("southReturnStandingSeam."+i,"metalPanelJoint","fadedZincRoof",u-.008,u+.008,.54,3.09,.043);
    return true;
  }
  if(w.edge!==southTwoAEvidence.mainEdge)return false;
  if(Math.abs(w.length-southTwoAEvidence.spanM)>.025)throw Error("Recheck changed south public shop wall length: "+w.key);
  metalFascia(w,"southMain");
  for(const [i,b] of bays.entries())bay(w,b,i);
  for(const [i,u] of piers.entries())pillar(w,"southPier."+i,u,i===2?.158:.137);
  // Only the large readable first word and simple stock of this plaque
  // are represented; no source pixels, business logotype, or smaller text.
  const title=22.36;
  w.solid("southWhitePlaque","retailSignFascia","frame",title,3.559,3.02,.566,.174);
  const scaleHeight=.304,scaleWidth=2.63,word="ЛАВА ",depth=.181;
  sign(w,"southObservedShopWord",word,title,3.508,scaleWidth,scaleHeight,"deepBrick",depth);
  if(w.lod!=="far"){
    // The shared five-column caption alphabet does not contain Ш. Keep its
    // normal slot blank and emit the three uprights and heel as real faces;
    // packing and wall winding match the existing 5 by 7 glyphs exactly.
    const sy=scaleHeight/7,sc=Math.min(scaleWidth/(word.length*6-1),sy*1.72),dir=w.reverse?-1:1;
    const bar=(id:string,l:number,r:number,bottom:number,top:number)=>{
      const x=title+dir*(l-14.5)*sc,z=title+dir*(r-14.5)*sc;
      w.wall("southObservedShopWord.sha."+id,"raisedSign","deepBrick",Math.min(x,z),Math.max(x,z),
        3.508+bottom*sy,3.508+top*sy,depth);
    };
    for(const i of [24,26,28])bar("stem."+i,i,i+1,1,7);
    bar("base",24,29,0,1);
  }
  return true;
}
