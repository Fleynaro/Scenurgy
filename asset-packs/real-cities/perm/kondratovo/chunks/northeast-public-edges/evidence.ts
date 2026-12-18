import type {XZ} from "../../../../construction/observed-model";
export type ArchiveCentreline={id:string;halfWidthM:number;path:readonly XZ[]};
export type EdgeSpec={
 id:string; ownedArchiveSheets:readonly string[]; material:"asphalt"|"gravel";
 parts:readonly {trace:readonly XZ[];walkWidthM:number;kerb:boolean;fitStart?:readonly XZ[];fitEnd?:readonly XZ[]}[];
 inside:XZ; roads:readonly ArchiveCentreline[]; witnesses:readonly string[];
};
const mainLocal:ArchiveCentreline={id:"13565979",halfWidthM:3.7,path:[[251.51,121.61],[243.58,181.32]]};
const mainTower:ArchiveCentreline={id:"13565979",halfWidthM:3.7,path:[[242.1,192],[240.04,206.08],[238.14,216.55],[236.55,222.58],[230.88,244.05]]};
/** Edges are local, photo-constrained surface extents in east/north metres.
 * The pinned road paths are existing, immutable map data. Not a new route. */
export const northeastPublicEdges:readonly EdgeSpec[]=[
 {id:"kamskayaPublicTurn",ownedArchiveSheets:["15/21491/9902"],material:"asphalt",
  inside:[248.2,150.02],roads:[mainLocal,{id:"7678982",halfWidthM:3.25,path:[
   [247.70,149.86],[252.78,150.81],[257.54,151.76],[262.30,153.35],[266.43,155.26],[276.90,162.87],
  ]}],
  parts:[
   {trace:[[252.32,166.13],[253.02,163.36],[254.03,161.33],[255.48,159.85],[257.13,158.98],[259.23,158.82],[261.28,159.06],[262.72,159.45]],
    walkWidthM:1.55,kerb:true,fitStart:[[248.95,171.30],[249.38,168.84]],fitEnd:[[265.5,159.19],[269.40,158.20]]},
   {trace:[[253.12,137.90],[253.27,140.80],[253.82,143.60],[254.74,145.50],[256.24,147.20],[258.17,148.45],[260.62,149.51],[263.83,150.38],[265.40,151.12]],
    walkWidthM:1.43,kerb:true,fitEnd:[[268.80,154.50]]},
  ],
  witnesses:["1408434898_648982036_23_1759222467","1408436944_648980431_23_1758789100","1408434570_648979465_23_1759222471"]},
 {id:"towerPublicLip",ownedArchiveSheets:["15/21490/9902","15/21491/9902"],material:"asphalt",
  inside:[239.26,216.82],roads:[mainTower,{id:"6518897",halfWidthM:2.1,path:[[238.14,216.55],[243.53,218.46],[243.57,218.46],[255.32,222.58],[257.54,224.49]]}],
  parts:[{trace:[[242.556,213.14],[242.82,213.66],[243.05,214.44],[243.99,215.25],[245.30,215.92],[246.91,216.50],[248.24,217.13]],
   walkWidthM:1.55,kerb:true,fitEnd:[[249.40,218.37],[252.34,220.01]]}],
  witnesses:["1408434087_648976354_23_1759222475","1408433437_648973379_23_1759222480"]},
 {id:"kioskWornApron",ownedArchiveSheets:["15/21491/9902"],material:"gravel",
  inside:[297.27,-3.0],roads:[{id:"10667615",halfWidthM:2.1,path:[[288.98,-6.02],[305.65,0],[364.56,21.28]]}],
  parts:[{trace:[[290.98,-3.067],[292.64,-1.69],[294.23,-.27],[295.59,.46],[297.29,.90],[298.51,.85],[299.85,.64],[301.12,.84],[302.48,1.06],[305.32,2.105]],
   walkWidthM:0,kerb:false}],
  witnesses:["1408436730_648995050_23_1759222416","1408437237_648998385_23_1759222412","1408443542_648995665_23_1789969490"]},
];
