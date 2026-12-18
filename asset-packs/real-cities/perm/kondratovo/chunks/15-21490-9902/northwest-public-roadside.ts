import {Survey,type Ink,type XYZ} from "../../../../construction/observed-model";
import {roadSign,type SignKind} from "../../../../signs/public-street-signs";
import {geoPoint} from "../../coords";
import {solveParkingCentre,type PublicStreetView} from "../../construction/parking-observation";

/** Matching diamond centre at three independently positioned public-road stations.
 * This reuses the camera-ray fitter; it does not invent a parking space at the sign. */
const observations=[
 ["1408388829_648986236_23_1759223512",56.099576,57.978424,-115.3279,514,122],
 ["1408390404_648983653_23_1759223508",56.099840,57.978654,-141.3756,321,258],
 ["1408392038_648981026_23_1759223503",56.100114,57.978888,-144.4086,362,251],
] as const;
const fit=solveParkingCentre(observations.map(([station,lon,lat,yaw,px,py])=>({
 view:{station,at:geoPoint(lon,lat),yaw,pitch:1,hfov:32} satisfies PublicStreetView,px,py})));
export const northWestPairedSign={...fit,cell:"x-3-z1",sourceTile:"15/21490/9902",adjoiningStreet:"3495268",
 faceYaw:35,faceYawToleranceDeg:10,lowerCentre:2.00,upperCentre:2.78,heightsEstimated:true} as const;

/** A scaled instance still calls the same pack-wide sign builder. Individual physical
 * boards are a little smaller than the standard card; one shared pole supports both.
 * Uniform scaling preserves the common glyph winding and normals through the ENU transform. */
class BoardInstance extends Survey{
 constructor(private dst:Survey,private placeAt:XYZ,private scale:number){super(dst.lod);}
 override tri(id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cornerNormals?:readonly [XYZ,XYZ,XYZ]){
  const m=(p:XYZ):XYZ=>[this.placeAt[0]+this.scale*p[0],this.placeAt[1]+this.scale*p[1],this.placeAt[2]+this.scale*p[2]];
  this.dst.tri(id,kind,ink,m(a),m(b),m(c),away,cornerNormals);
 }
}
export function drawNorthwestPairedSign(s:Survey,cell?:string){
 const a=northWestPairedSign;if(cell&&cell!==a.cell)return {posts:0,boards:0};
 const [x,,z]=a.position,yaw=a.faceYaw*Math.PI/180,nx=Math.sin(yaw),nz=Math.cos(yaw);
 const post=(y:number):XYZ=>[x-.044*nx,y,z-.044*nz];
 s.rod("nw.road3495268.boardPost","signPost","zinc",post(.01),post(2.98),.029,.026);
 const plate=(kind:SignKind,y:number,size:number)=>roadSign(new BoardInstance(s,[x,y,z],size),"nw.road3495268."+kind,kind,0,0,a.faceYaw,false,0);
 plate("priority",a.upperCentre,.82);plate("hump-board",a.lowerCentre,.88);
 return {posts:1,boards:2};
}
