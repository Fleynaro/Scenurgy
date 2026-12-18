import type {StreetFrontWall} from "./reviewed-street-front";
export const upperSlobodskayaFronts:Readonly<Record<string,readonly StreetFrontWall[]>>={
 // The first wall is a visible warm gable behind the orchard. The lower entrance is hidden.
 "1580397554":[{key:"p0.d0.r0.w2",a:[622.47,-302.66],b:[617.70,-291.83],h:6,wall:"warmBrick",style:"upperOrchardGable"}],
 // The side and garage are already independent source shell parts.
 "1580402654":[
  {key:"p0.d0.r0.w2",a:[609.46,-354.40],b:[614.86,-366.78],h:8,wall:"goldBrick",style:"upperWindowStack"},
  {key:"p1.d0.r0.w2",a:[612.00,-353.77],b:[612.95,-355.99],h:3,wall:"goldBrick",style:"upperPortico"},
  {key:"p2.d0.r0.w3",a:[597.08,-355.04],b:[604.38,-351.87],h:3,wall:"warmBrick",style:"garageAnnex"},
 ],
 // The street front is articulated as three edges in the source ring, not a smoothed rectangle.
 "1580413264":[
  {key:"p0.d0.r0.w2",a:[660.89,-376.30],b:[658.35,-370.59],h:6,wall:"honey",style:"upperWindowStack"},
  {key:"p0.d0.r0.w4",a:[657.71,-370.59],b:[655.81,-366.14],h:6,wall:"goldBrick",style:"middleGabledEntry",porchAt:.53},
  {key:"p0.d0.r0.w6",a:[656.44,-365.82],b:[653.58,-359.48],h:6,wall:"honey",style:"upperGarageAndSideWindow"},
 ],
};
// Optically inferred only. The original source wall rails and heights remain independently available.
export const upperSlobodskayaEvidence={
 "1580397554":{photo:["1408469908_649026006_23_1759225060","1408471179_649028959_23_1759225065"],reading:"warm gable with an arched attic vent, partly hidden by orchard; lower entrance not assigned"},
 "1580402654":{photo:["1408472390_649031676_23_1759225068","1408473654_649034506_23_1759225073"],reading:"small dark hip over the observed stair entrance; separate garage annex"},
 "1580413264":{photo:["1408473654_649034506_23_1759225073","1408474859_649037223_23_1759225077"],reading:"cream gable, red-brown porch canopy, side garage and narrow frames"},
} as const;
