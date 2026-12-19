import type { Context, XZ } from "../contracts";
import { fade, noise } from "./fields";

type Shoulder = Readonly<XZ & {fresh:number;road:number;riverfront?:number}>;

/** @param seed - Immutable world seed, never a camera or page order.
 * @param p - Physical freshwater distance and effective authored bank claim.
 * @param habitat - Local park/plant/season settings, including explicit zero.
 * @returns A continuous, clumped succession weight on the dry inter-terrace
 * shoulder. Keep the 0–16 m stone/walk and the upper promenade lip intact. */
export function riverShoulder(seed:number,p:Shoulder,habitat?:Context):number {
  if (habitat?.region!=="russia" || (habitat.era && habitat.era!=="modern") ||
      habitat.plantCover===0 || habitat.urbanDetail===0 ||
      (habitat.snow??0)>.16 || (habitat.winter??0)>.36 ||
      habitat.landUse==="industrial" || habitat.landUse==="service" ||
      (habitat.industry??0)>=.45 || !p.riverfront || p.fresh<=16 || p.fresh>=25 || p.road<8.5)
    return 0;
  // Slow scallops make alternating grass and exposed alluvium at the
  // district scale. Faster pockets break the vegetation edge within
  // the existing four-metre terrain triangulation; no baked shadow.
  const belt=.73*noise(seed^0x509a3,p.x+.21*p.z,p.z,24)+
    .27*noise(seed^0x827c1,p.x,p.z,8.5);
  const lip=17.1-1.6*belt;
  const cover=(1-fade(p.fresh-lip,3.8))*fade(p.fresh-22.0,3.0);
  const vigour=Math.min(1,.27+.61*(habitat.plantCover??.68)+.17*(habitat.wetness??.43));
  return Math.max(0,cover*p.riverfront*vigour*(.62+1.25*belt));
}

/** @param seed - Shared bank palette seed.
 * @param p - Signed sample of the same topsoil, metres.
 * @param w - Accepted native shoulder fraction.
 * @returns Grass, loam and mineral mix in linear albedo; material only. */
export function shoulderColour(seed:number,p:XZ,w:number) {
  const damp=noise(seed^0x5c71,p.x,p.z,10.6);
  const reed=[.108+.028*damp,.205+.031*damp,.072+.019*damp] as const;
  const floor=[.224+.021*damp,.205+.018*damp,.157+.024*damp] as const;
  return {rgb:reed.map((c,i)=>Number(floor[i])+Math.min(1,w*1.52)*(c-Number(floor[i]))),
    mix:Math.min(.83,w*1.19)};
}
