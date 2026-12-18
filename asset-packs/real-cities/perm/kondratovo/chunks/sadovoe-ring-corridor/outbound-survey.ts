import type {XZ} from "../../../../construction/observed-model";

/** Three positions on the same publicly visible road on one archival date.
 * The paint positions and low fixtures are local visual fits, never a
 * surveyed traffic layout or a model of anyone's restricted access. */
export const ringOutbound = {
 date:"2025-09-15",owner:"x3-z-4",tile:"15/21491/9903",
 road:"11852634",drive:"2709689",grass:"3689459",eastGrass:"2073293",
 sourceWalk:"17840231",
 stations:["1408443542_649034842_23_1759225450","1408446596_649035089_23_1759225444",
   "1408449710_649035381_23_1759225438"],
 // Road photos east/west show *one* calm zone with separate western and
 // eastern traces. It is over 35m from the earlier E311 checker.
 calm:[
  {id:"west",e:347.40,span:5.74,width:.355,bands:15},
  {id:"east",e:350.65,span:5.66,width:.31,bands:15},
 ],
 westReturn:[[335.83,-374.33],[336.98,-374.12],[337.91,-373.53],[338.56,-372.66],[338.98,-371.55]],
 eastReturn:[[343.87,-367.1],[343.64,-370.01],[343.92,-372.37],[344.55,-374.22],[345.5,-374.99],[346.62,-375.39]],
 warning:[
  {id:"north",position:[349.29,-375.19],yaw:95,height:2.20},
  {id:"south",position:[348.60,-383.70],yaw:275,height:2.36},
 ],
 bushes:[
  {id:"curve-back",position:[345.88,-371.46],size:1.16},
  {id:"long-trail-setback",position:[356.68,-372.60],size:.97},
  {id:"low-autumn",position:[364.19,-373.45],size:1.19},
 ],
} as const satisfies {date:string;owner:string;tile:string;road:string;drive:string;grass:string;eastGrass:string;sourceWalk:string;
 stations:readonly string[];calm:readonly {id:string;e:number;span:number;width:number;bands:number}[];
 westReturn:readonly XZ[];eastReturn:readonly XZ[];
 warning:readonly {id:string;position:XZ;yaw:number;height:number}[];
 bushes:readonly {id:string;position:XZ;size:number}[]};
