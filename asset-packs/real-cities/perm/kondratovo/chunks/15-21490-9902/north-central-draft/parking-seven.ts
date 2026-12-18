import {sameHeightHeading,solveParkingCentre,type PublicStreetView} from "../../../construction/parking-observation";
import type {PlanPoint} from "../../../coords";
/** Anonymous survey marks only. No vehicles, identifying features, photographs or restricted-area
 * entrances are stored. Independently match occupied patches of the public street apron in
 * two local 2023 views. The opposite, parallel parking in the drive lane is NOT promoted. */
type Pair=readonly [number,number];
const camera:Record<string,readonly [string,number,number,number,number]>={
 W0:["1408420987_648976096_23_1691908643",112.77218,205.26990,133.37590,-6.80528],
 W1:["1408421972_648975916_23_1691908640",122.53467,207.05222,-168.74024,-7.83635],
 A0:["1408421972_648975916_23_1691908640",122.53467,207.05222,122.19667,-5.57082],
 A1:["1408423654_648975658_23_1691908636",139.21965,209.61444,-150.77623,-6.69583],
 B0:["1408424793_648975434_23_1691908633",150.52044,211.84240,137.52860,-6.88490],
 B1:["1408425944_648975310_23_1691908630",161.93959,213.06799,-155.64628,-7.36146],
 C0:["1408425944_648975310_23_1691908630",161.93959,213.06799,136.78778,-7.34901],
 C1:["1408427060_648975142_23_1691908627",173.00372,214.73912,-155.22137,-7.45721],
 D0:["1408426547_648975220_23_1691908628",167.91541,213.95926,125.31436,-6.29988],
 D1:["1408428134_648974962_23_1691908624",183.65366,216.52163,-146.80668,-6.62298],
 E0:["1408428134_648974962_23_1691908624",183.65366,216.52163,155.52269,-8.65135],
 E1:["1408429261_648974782_23_1691908621",194.83609,218.30419,-141.35709,-6.06347],
 F0:["1408428134_648974962_23_1691908624",183.65366,216.52163,127.87805,-6.60015],
 F1:["1408429261_648974782_23_1691908621",194.83609,218.30419,-165.07293,-8.23363],
};
const view=(k:string):PublicStreetView=>{const [station,e,n,yaw,pitch]=camera[k]!;return {station,at:[e,n],yaw,pitch,hfov:58};};
type Reading=readonly [string,string,Pair,Pair,number,(readonly [0|1,PlanPoint,PlanPoint])?];
// px/py in the native 784×480 projected view. Use the same roof landmark in both frames.
// Wheel centres, when visible without occlusion, provide direction independently of the face of the building.
const marks:readonly Reading[]=[
 ["west-pair-east","W",[150,235],[278,231],350],["west-pair-west","W",[277,251],[504,232],350,[0,[351,341],[197,389]]],
 ["first-pocket","A",[256,239],[470,247],350,[1,[404,335],[596,371]]],
 ["central-pair-east","B",[187,217],[236,228],350,[1,[144,324],[218,397]]],["central-pair-west","B",[342,229],[425,220],350,[0,[411,300],[309,335]]],
 ["middle-row-four","C",[106,208],[70,260],170],["middle-row-three","C",[247,215],[239,229],350],
 ["middle-row-two","C",[401,225],[420,209],350],["middle-row-one","C",[576,231],[538,199],350],
 ["short-inward-bay","D",[346,227],[505,214],170,[1,[512,302],[398,276]]],
 ["eastern-pair-west","E",[301,229],[470,225],350,[1,[398,297],[551,335]]],
 ["eastern-pair-east","F",[291,214],[460,204],350,[0,[369,310],[197,347]]],
];
export const northCentralParkingSlots=marks.map(([key,pair,a,b,h,w])=>{
 const first=view(pair+"0"),second=view(pair+"1");
 const fix=solveParkingCentre([{view:first,px:a[0],py:a[1]},{view:second,px:b[0],py:b[1]}]);
 const yawDegrees=w?sameHeightHeading(w[0]?second:first,w[1],w[2]):h;
 return {id:"kondratovo-seven-apron-"+key,...fix,yawDegrees,tile:"15/21490/9902",sourceAreaId:"6515563",
  evidence:"parked-in-multiple-panoramas" as const,yawEvidence:w?"two visible wheel centres on approximately level ground":"estimated public apron normal and visually observed end toward the street",
  access:"clearance-review",autoPlace:false,footprintCheck:{lengthM:3.8,widthM:1.62,kind:"conservative-test-envelope" as const},
  uncertainty:{centreM:.9,headingDegrees:w?16:30,boundaries:"Unmarked frontage. Archive road and walk axes retained; cross-check clearance before future spawning."}};
});
