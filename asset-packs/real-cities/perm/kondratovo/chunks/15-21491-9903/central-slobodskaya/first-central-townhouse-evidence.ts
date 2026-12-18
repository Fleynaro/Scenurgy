import type {StreetFrontWall} from "./reviewed-street-front";

// The three owners overlap only where the original archive parts overlap. Keep their strict
// shell ownership and select only the actually readable exterior face on each street rail.
export const firstCentralTownhouses:Readonly<Record<string,readonly StreetFrontWall[]>>={
 "1580399684":[
  {key:"p0.d0.r0.w2",a:[514.16,-172.77],b:[527.49,-167.05],h:8,wall:"goldBrick",style:"centralRowEndGable"},
  {key:"p0.d0.r0.w3",a:[527.49,-167.05],b:[531.94,-177.53],h:8,wall:"warmBrick",style:"centralRowFacing",porchAt:.44},
 ],
 "1580399864":[
  {key:"p0.d0.r0.w3",a:[534.80,-183.87],b:[539.24,-194.35],h:8,wall:"honey",style:"centralRowFacing",porchAt:.73},
 ],
 "1580399444":[
  {key:"p0.d0.r0.w1",a:[512.26,-168.64],b:[526.86,-162.29],h:6,wall:"goldBrick",style:"centralRowEndGable"},
  {key:"p0.d0.r0.w6",a:[532.26,-174.99],b:[536.70,-185.46],h:6,wall:"goldBrick",style:"centralRowFacing",porchAt:.32},
  {key:"p0.d0.r0.w10",a:[539.56,-191.81],b:[543.69,-202.01],h:6,wall:"honey",style:"centralRowFacing",porchAt:.65},
  {key:"p0.d0.r0.w14",a:[546.55,-208.35],b:[552.58,-222.00],h:6,wall:"warmBrick",style:"centralRowFacing",porchAt:.61},
  {key:"p3.d0.r0.w0",a:[537.02,-184.51],b:[540.20,-192.44],h:3,wall:"goldBrick",style:"centralRowPorchWing"},
  {key:"p2.d0.r0.w0",a:[546.23,-204.54],b:[548.13,-208.99],h:3,wall:"goldBrick",style:"centralRowPorchWing"},
 ],
};
export const firstCentralTownhouseEvidence={
 "1580399684":{photo:["1408462183_649011657_23_1759224435","1408464903_649014520_23_1759225038"],basis:"street-end gable, staggered narrow windows and dark brick plinth; courtyard rear unreviewed"},
 "1580399864":{photo:["1408464903_649014520_23_1759225038","1408466269_649017417_23_1759225044"],basis:"dark canopy, two upper mullioned windows and open garage away from entry"},
 "1580399444":{photo:["1408464903_649014520_23_1759225038","1408466269_649017417_23_1759225044"],basis:"separate continuous row archive owner; only visible porch bays reused under independent part keys"},
} as const;
