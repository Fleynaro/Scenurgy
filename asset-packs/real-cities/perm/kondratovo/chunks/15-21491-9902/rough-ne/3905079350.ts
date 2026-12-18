import sourceCell from "../../../stream-data/cells/x3-z1.json";
import {roughNortheast,type FaceStrip,type FrontMass} from "../../../rough-ne/shell";

const id="3905079350";
export const warmRoofWitnesses=[
 "1408441198_648976635_23_1758789091",
 "1408439086_648978668_23_1758789095",
 "1408442230_648976992_23_1789968140",
] as const;

/** The orange front spans the north edge of this one distinct canopy.
 * In both offset street views a lighter roof hem and darker framed amber
 * zone sit above the orange boards. Foliage and an external fence obscure
 * the corners; this is a measured footprint with one supported side. */
const upper=[.067,.212,.360,.510,.657,.795,.931] as const;
const frame=upper.map((u,i):FaceStrip=>
 ["warmCanopyFrame."+i,"shopWalnut",u-.011,u+.011,1.52,2.76,.062]);
const apron=upper.slice(0,-1).map((u,i):FaceStrip=>
 ["warmCanopyLowerBoard."+i,i===2||i===4?"terra":"storeOrange",
  u+.013,upper[i+1]!-.012,.36,1.57,.041]);
const major:FaceStrip[]=[
 ["warmCanopyLowHem","warmBand",.035,.965,.22,.38,.034],
 ["warmCanopyAmber","mustardPanel",.065,.934,1.59,2.66,.034],
 ["warmCanopyUpperShade","shopWalnut",.045,.955,2.62,2.765,.057],
 ["warmCanopyDivider","warmBand",.049,.951,1.516,1.614,.052],
 ["warmCanopyEave","sill",.006,.994,2.77,2.98,.110],
];
export const observedWarmRoofFace:FrontMass={
 part:id,edge:3,finish:"shopWalnut",bands:[...major,...apron,...frame],
 farBands:[...major,["warmCanopyMass","storeOrange",.070,.930,.36,1.57,.038]],
};

export const house=roughNortheast(sourceCell,{
 id,class:"outbuilding",boundary:"inside",numbers:[],residentialParts:[],
 stations:warmRoofWitnesses,fronts:[observedWarmRoofFace],
});
