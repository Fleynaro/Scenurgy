import {solveParkingCentre} from "../../../construction/parking-observation";
import {fourPublicArms} from "./four-court";
type Reading=readonly [string,number,number,number,number,number];
interface Entry{id:string;leg:keyof typeof fourPublicArms;sights:readonly Reading[];yaw:number;axis:string}
/** Three separately located public 2023 panorama stations per stationary vehicle.
 * Entries are virtual observations, not live parking, legal marked spaces or mesh geometry.
 * Coordinates are public road-camera positions and unidentifiable image-space roof or body landmarks;
 * no image, make, plate, person or vehicle geometry is included. Each owner is recorded once. */
const survey:readonly Entry[]=[
 {id:"west-dark",leg:"west",yaw:9,axis:"triangulated prominent end and roof of the stationary vehicle",sights:[
  ["1408415469_648999789_23_1691910352",58.04618,-29.7373,166.74647,288,124],
  ["1408415982_648999834_23_1691910353",63.13484,-30.18274,-151.36294,277,107],
  ["1408414956_648999755_23_1691910350",52.95752,-29.40324,146.30098,197,104]
 ]},
 {id:"west-white",leg:"west",yaw:4,axis:"triangulated prominent end and roof of the stationary vehicle",sights:[
  ["1408417104_648999912_23_1691910356",74.25889,-30.96219,129.91235,332,115],
  ["1408418058_648999991_23_1691910359",83.72618,-31.74164,-130.65739,208,97],
  ["1408417611_648999957_23_1691910358",79.28839,-31.4076,-151.12234,188,107]
 ]},
 {id:"west-red",leg:"west",yaw:289,axis:"triangulated prominent end and roof of the stationary vehicle",sights:[
  ["1408418667_649000036_23_1691910361",89.76158,-32.18702,127.34759,135,102],
  ["1408419914_649000126_23_1691910364",102.12822,-33.07774,-127.16944,111,159],
  ["1408419239_649000081_23_1691910362",95.44195,-32.63239,128.24094,188,119]
 ]},
 {id:"central-box",leg:"centre",yaw:176,axis:"triangulated prominent end and roof of the stationary vehicle",sights:[
  ["1408421393_649001967_23_1691910375",116.80303,-51.34321,128.1617,265,96],
  ["1408421339_649002506_23_1691910377",116.27065,-56.68933,47.74214,298,118],
  ["1408421292_649003023_23_1691910378",115.79743,-61.8127,32.64398,188,88]
 ]},
 {id:"east-dark-wagon",leg:"east",yaw:185,axis:"paired visible nose / tail and registered curb alignment",sights:[
  ["1408424501_649002877_23_1691910394",147.63132,-60.36374,39.04473,153,105],
  ["1408424590_649001698_23_1691910398",148.51845,-48.6691,147.54687,238,104],
  ["1408424549_649002326_23_1691910396",148.10448,-54.90624,85.86404,205,139]
 ]},
 {id:"east-utility",leg:"east",yaw:2,axis:"triangulated prominent end and roof of the stationary vehicle",sights:[
  ["1408424590_649001698_23_1691910398",148.51845,-48.6691,63.65501,229,132],
  ["1408424644_649001091_23_1691910399",149.05076,-42.65471,133.70001,308,102],
  ["1408424549_649002326_23_1691910396",148.10448,-54.90624,20.57021,222,96]
 ]},
 {id:"east-gray",leg:"east",yaw:5,axis:"paired visible nose / tail and registered curb alignment",sights:[
  ["1408424644_649001091_23_1691910399",149.05076,-42.65471,40.64111,120,100],
  ["1408424728_649000002_23_1691910402",149.87874,-31.85108,142.86751,98,164],
  ["1408424674_649000586_23_1691910401",149.34642,-37.64272,37.77747,176,118]
 ]},
 {id:"east-black",leg:"east",yaw:185,axis:"paired visible nose / tail and registered curb alignment",sights:[
  ["1408424728_649000002_23_1691910402",149.87874,-31.85108,57.94056,76,118],
  ["1408424835_648999048_23_1691910406",150.94345,-22.38398,149.65943,240,122],
  ["1408424775_648999564_23_1691910404",150.35194,-27.50735,80.28101,215,168]
 ]},
];
const native=(x:number,n:number,target:number)=>(x+.5)*target/n-.5;
export const northCentralFourParkingSlots=survey.map(r=>{
 const fix=solveParkingCentre(r.sights.map(([station,e,n,yaw,x,y])=>({view:{station,at:[e,n],yaw,pitch:-12,hfov:86},px:native(x,384,784),py:native(y,235,480)})));
 const [a,b]=fourPublicArms[r.leg],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),v=((fix.position[0]-a[0])*dz-(fix.position[2]-a[1])*dx)/l;
 // Centreline is archival and mandatory, unlike the GNSS offset of a panorama.
 // In particular, do NOT push western markers away from the mapped road arbitrarily:
 // a real stationary observation is not permission to insert a vehicle in a passing lane.
 const roadConflict=Math.abs(v)<2.1+1.62/2;
 return {id:"kondratovo-four-apron-"+r.id,...fix,yawDegrees:r.yaw,tile:fix.position[2]>=-61.64?"15/21490/9902":"15/21490/9903",sourceAreaId:"10660544",
  evidence:"parked-in-multiple-panoramas" as const,yawEvidence:r.axis,access:"clearance-review",autoPlace:false,registration:roadConflict?"road-centreline conflict":"kerb and walkway review",
  archiveCentrelineOffsetM:Math.round(Math.abs(v)*100)/100,footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
  uncertainty:{centreM:1.3,headingDegrees:22,boundaries:"No legal or painted bay is asserted. An occupied patch in the imagery can overlap the registered street."}};
});
