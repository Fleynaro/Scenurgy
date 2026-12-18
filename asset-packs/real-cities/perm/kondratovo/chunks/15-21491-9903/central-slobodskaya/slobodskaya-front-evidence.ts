import type {StreetFrontWall} from "./reviewed-street-front";

/** Continuation of Centralnaya to Slobodskaya in the 2025-09-15 street survey.
 * These wall rails belong to individual archive owners, never relocated by the facade model.
 * Features and roof rises remain photographic approximations, not measured entrance records. */
export const furtherCentralFronts:Readonly<Record<string,readonly StreetFrontWall[]>>={
 // Group 2241470728: the rough upper roof is hidden in both street views. No roof replacement.
 "2241470728":[
  {key:"p0.d0.r0.w8",a:[703.75,-173.37],b:[711.05,-174.01],h:6,wall:"rust",style:"veranda"},
  {key:"p0.d0.r0.w6",a:[699.94,-174.32],b:[703.75,-174.64],h:6,wall:"russet",style:"quietRedWing"},
  {key:"p0.d0.r0.w10",a:[710.73,-175.59],b:[714.54,-175.91],h:6,wall:"russet",style:"quietRedWing"},
 ],
 "2024640125":[
  {key:"p0.d0.r0.w1",a:[746.28,-178.76],b:[753.90,-179.71],h:6,wall:"goldBrick",style:"yellowPorch"},
  {key:"p0.d0.r0.w3",a:[753.90,-178.12],b:[760.29,-179.08],h:6,wall:"warmBrick",style:"yellowPorch"},
  {key:"p0.d0.r0.w7",a:[740.25,-176.86],b:[746.60,-177.49],h:6,wall:"goldBrick",style:"yellowPorch"},
  {key:"p1.d0.r0.w3",a:[744.38,-178.76],b:[755.85,-180.03],h:8,wall:"goldBrick",style:"yellowPorch"},
  {key:"p2.d0.r0.w3",a:[746.60,-177.49],b:[753.90,-178.12],h:3,wall:"goldBrick",style:"yellowPorch",porchAt:.69},
 ],
 "4165153739":[
  {key:"p0.d0.r0.w1",a:[753.26,-150.19],b:[733.58,-147.97],h:8,wall:"honey",style:"longGlazedBay"},
 ],
 "1580379904":[
  {key:"p0.d0.r0.w5",a:[725.33,-147.02],b:[715.49,-146.07],h:6,wall:"honey",style:"hipFront"},
  {key:"p2.d0.r0.w3",a:[715.49,-145.44],b:[711.68,-145.12],h:3,wall:"warmBrick",style:"garageAnnex"},
 ],
 // 1580396604, Slobodskaya: the gable and dark arched attic window read from both angles.
 "1580396604":[
  {key:"p0.d0.r0.w3",a:[567.50,-257.23],b:[573.89,-271.52],h:6,wall:"rust",style:"steepGable"},
  {key:"p1.d0.r0.w0",a:[573.26,-260.09],b:[575.16,-265.17],h:3,wall:"russet",style:"quietRedWing"},
 ],
};
export const furtherCentralEvidence={
 "2241470728":{photos:["1408481678_649013487_23_1759224478","1408478653_649013285_23_1759224471"],roof:"unconfirmed; retain original",front:"red masonry and pale arcaded veranda"},
 "2024640125":{photos:["1408485114_649013847_23_1759224493","1408481678_649013487_23_1759224478"],roof:"dark gable and broad eaves",front:"warm brick, dark plinth and right-side recessed porch"},
 "4165153739":{photos:["1408485114_649013847_23_1759224493","1408481678_649013487_23_1759224478"],roof:"deep charcoal two-plane roof",front:"band of tall divided panes and a dark garage opening"},
 "1580379904":{photos:["1408481678_649013487_23_1759224478","1408478653_649013285_23_1759224471"],roof:"dark front-facing gable",front:"plain masonry gable and left garage annex"},
 "1580396604":{photos:["1408468685_649023042_23_1759225054","1408467606_649020269_23_1759225049"],roof:"steep warm-dark gable",front:"burnt brick with a tall upper polygonal window"},
} as const;
