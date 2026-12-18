import type {StreetFrontWall} from "./reviewed-street-front";

// Four distinct mid-Slobodskaya facades. Geometry below comes from the source owner's
// named edge, in ENU metres. The location and height of individual frames is optical.
export const middleSlobodskayaFronts:Readonly<Record<string,readonly StreetFrontWall[]>>={
 "1580402994":[
  {key:"p0.d0.r0.w3",a:[673.63,-423.32],b:[668.23,-410.62],h:6,wall:"goldBrick",style:"middleGabledEntry",porchAt:.28},
  {key:"p1.d0.r0.w4",a:[678.71,-425.54],b:[677.12,-421.73],h:3,wall:"goldBrick",style:"garageAnnex"},
 ],
 "1580403014":[
  {key:"p0.d0.r0.w3",a:[639.94,-424.91],b:[645.66,-438.24],h:6,wall:"warmBrick",style:"warmGarageHip"},
 ],
 "1580403154":[
  {key:"p0.d0.r0.w0",a:[660.59,-472.84],b:[666.98,-487.80],h:6,wall:"honey",style:"middleShallowBay"},
  {key:"p1.d0.r0.w1",a:[666.66,-475.70],b:[668.56,-480.18],h:3,wall:"warmBrick",style:"middleBayWing"},
 ],
 "1580403424":[
  {key:"p0.d0.r0.w3",a:[706.66,-475.37],b:[702.21,-465.53],h:6,wall:"honey",style:"middleTallHip"},
 ],
};
export const middleSlobodskayaEvidence={
 "1580402994":{photo:["1408474859_649037223_23_1759225077","1408476219_649040175_23_1759225082"],reading:"Golden gable, photographed glazed porch and attached dark garage"},
 "1580403014":{photo:["1408474859_649037223_23_1759225077","1408476219_649040175_23_1759225082"],reading:"One clear street face only; ochre masonry, warm red shoulder-level garage and dark hip"},
 "1580403154":{photo:["1408477496_649043083_23_1759225086","1408478611_649045957_23_1759225091"],reading:"Tall triangular front, arched attic vent and a shallow box bay"},
 "1580403424":{photo:["1408477496_649043083_23_1759225086","1408478611_649045957_23_1759225091"],reading:"Tall narrow paired frames above a brown shallow eave; gravel and closed entrance not inferred"},
} as const;
