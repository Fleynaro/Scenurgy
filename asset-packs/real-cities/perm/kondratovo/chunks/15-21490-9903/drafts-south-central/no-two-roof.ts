import type {Survey,XYZ} from "../../../../../construction/observed-model";
/**
 * Street-visible raised roof at house no. 2. First public picture supplies the
 * long north eave + small north dormer; the independent NE view resolves that
 * the raised strip ends in a windowed gable, not an extra flat rectangle.
 * Coordinates are fitted in the true main-part footprint, not taken from a
 * neighbour. Heights are photogrammetric *estimates*, not surveyed dimensions:
 * lower eave ~8 m, upper eave 10.1 m and ridge ~11.2 m (±1 m).
 */
export function drawNoTwoRoof(s:Survey) {
 const east=92,north=-387.0,cos=.9976975,sin=-.0678234,half=5.1,w=1.9,low=7.45,eave=10.12,ridge=11.2;
 const v=(u:number,z:number,y:number):XYZ=>[east+cos*u-sin*z,y,north+sin*u+cos*z];
 const n=(u:number,z:number,y=0):XYZ=>[cos*u-sin*z,y,sin*u+cos*z];
 const id="sc.g1580484734.p1580487634.crown";
 // Lower edge embeds in the surrounding lower pitched layer; no gap below or
 // free-floating roof board when the camera drops to the street.
 for(const k of [-1,1]){
  s.quad(id+".upperEave"+(k+1),"partiallyObservedWall","russet",v(-half,k*w,low),v(half,k*w,low),v(half,k*w,eave),v(-half,k*w,eave),n(0,k));
  s.quad(id+".upperGable"+(k+1),"partiallyObservedWall","russet",v(k*half,-w,low),v(k*half,w,low),v(k*half,w,eave),v(k*half,-w,eave),n(k,0));
  s.tri(id+".gableEnd"+(k+1),"partiallyObservedRoof","russet",v(k*half,-w,eave),v(k*half,w,eave),v(k*half,0,ridge),n(k,0));
  s.quad(id+".sheet"+(k+1),"partiallyObservedRoof","brownSlateRoof",v(-half-.12,k*(w+.15),eave-.07),v(half+.12,k*(w+.15),eave-.07),v(half+.12,0,ridge+.025),v(-half-.12,0,ridge+.025),n(0,k,.8));
 }
 if(s.lod!=="far"){
  // Only the oblique public view supports the upper east window pair.
  // Never extrapolate it on the unseen west end of the house.
  for(const [i,p] of [-.57,.54].entries()){
   s.quad(id+".eastWindow"+i,"partiallyObservedWindow","glass2",v(half+.025,p-.25,9.20),v(half+.025,p+.25,9.20),v(half+.025,p+.25,9.92),v(half+.025,p-.25,9.92),n(1,0));
  }
  // Small central streetward dormer, connected behind to the lower roof.
  const along=.45,front=3.45,rear=1.45,y0=8.50,yt=9.30,yp=9.67,du=.74;
  s.quad(id+".dormerFront","partiallyObservedDormer","umber",v(along-du,front,y0),v(along+du,front,y0),v(along+du,front,yt),v(along-du,front,yt),n(0,1));
  s.tri(id+".dormerPediment","partiallyObservedDormer","umber",v(along-du,front,yt),v(along+du,front,yt),v(along,front,yp),n(0,1));
  for(const side of [-1,1]){
   s.quad(id+".dormerCheek"+(side+1),"partiallyObservedDormer","umber",v(along+side*du,rear,y0),v(along+side*du,front,y0),v(along+side*du,front,yt),v(along+side*du,rear,yt),n(side,0));
   s.quad(id+".dormerCover"+(side+1),"partiallyObservedRoof","brownSlateRoof",v(along+side*(du+.08),front+.07,yt),v(along+side*(du+.08),rear,yt),v(along,rear,yp+.025),v(along,front+.07,yp+.025),n(side,0,1));
   const alongPane=along+side*.25;
   s.quad(id+".dormerLight"+(side+1),"partiallyObservedWindow","smokeGlass",v(alongPane-.19,front+.02,y0+.11),v(alongPane+.19,front+.02,y0+.11),v(alongPane+.19,front+.02,yt-.07),v(alongPane-.19,front+.02,yt-.07),n(0,1));
  }
 }
}
