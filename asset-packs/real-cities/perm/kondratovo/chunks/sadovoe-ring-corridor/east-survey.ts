import type {XZ} from "../../../../construction/observed-model";

/** Same visible road on 15 September 2025, matched in reciprocal road views.
 * Absolute heights are appearance estimates, and dates never draw together. */
export const ringEast2025 = {
 date:"2025-09-15",
 owner:"x3-z-4",
 street:"11852634",
 drive:"14816743",
 landingPaths:["18383457","2104644"],
 sourceCrossing:"17391250",
 olderAppearance:{date:"2023-08-15",alternating:true,
   stations:["1408442277_649035202_23_1691909406","1408443846_649033888_23_1691909400",
    "1408442122_649036392_23_1691909409"]},
 stations:["1408440434_649034607_23_1759225455","1408443542_649034842_23_1759225450",
   "1408446596_649035089_23_1759225444"],
 // Public east-facing stacked warning panel just behind the north kerb.
 warning:{position:[311.23,-372.15],green:"4708400",yaw:95,childrenY:2.66,humpY:1.91,uncertaintyM:.70},
 cover:{e:311.91,n:-375.81,radius:.301,uncertaintyM:.64},
 // Near the other local checker paint, not a second zebra, kerb or collider.
 checker:{center:[310.98,-375.94],span:5.53,run:.58,bands:15,bandWidth:.34},
 // Low foliage observed on the mapped little island. The branches are
 // reconstructed, with legs of the access and footways left free.
 bushes:[
  {id:"island-round",center:[331.43,-382.43],green:"3873341",size:.93},
  {id:"island-low",center:[330.40,-383.02],green:"3873341",size:.55},
  {id:"island-front",center:[331.95,-382.59],green:"3873341",size:.56},
 ],
 islandCurb:[[330.63,-381.42],[331.94,-381.42],[332.22,-381.52],
   [332.51,-382.21],[332.44,-382.60],[331.90,-383.64]],
 returnCurb:[[319.20,-380.12],[320.04,-380.88],[320.53,-381.39],[320.79,-381.74]],
} as const satisfies {date:string;owner:string;street:string;drive:string;landingPaths:readonly string[];
 sourceCrossing:string;olderAppearance:{date:string;alternating:boolean;stations:readonly string[]};stations:readonly string[];
 warning:{position:XZ;green:string;yaw:number;childrenY:number;humpY:number;uncertaintyM:number};
 cover:{e:number;n:number;radius:number;uncertaintyM:number};
 checker:{center:XZ;span:number;run:number;bands:number;bandWidth:number};
 bushes:readonly {id:string;center:XZ;green:string;size:number}[];islandCurb:readonly XZ[];returnCurb:readonly XZ[]};
