import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { dye, pigment, slider, variant, wear, type Values } from "../anatomy/controls";
import { family } from "../anatomy/provider";
import { fade } from "../anatomy/shape";

const schema = {
  ...pigment,
  base: dye("Coat", 0x87462c),
  dark: dye("Points", 0x211c1c),
  light: dye("Markings", 0xefe6d8),
  iris: dye("Iris", 0x643a27),
  tongue: dye("Tongue", 0xbb6973),
  maneColor: dye("Mane & tail", 0x211c1c),
  muzzle: dye("Muzzle", 0x483737),
  hoofColor: dye("Hooves", 0x544a41),
  height: slider("Conformation", "Withers (m)", 1.53, 1.25, 1.84),
  length: slider("Conformation", "Back length", 1, 0.87, 1.14),
  width: slider("Conformation", "Build", 1, 0.85, 1.14),
  eyeSize: slider("Head", "Eye size", 1, 0.9, 1.15),
  eyeSpacing: slider("Head", "Eye spacing", 1, 0.97, 1.03),
  blaze: slider("Markings", "Blaze width", 0.38),
  sock: slider("Markings", "White stockings", 0.02),
  fluff: slider("Coat", "Winter coat", 0.28),
  mane: slider("Coat", "Mane fall", 0.62),
  switch: slider("Coat", "Tail feathering", 0.48),
  saddle: wear("Saddle"),
  blanket: wear("Saddle cloth"),
  seat: slider("Integrated clothing", "Seat depth", 0.55),
  leather: dye("Leather", 0x523529),
  cloth: dye("Cloth", 0x254c55),
};
export type ImportedHorse = Values<typeof schema>;
const example = variant<ImportedHorse>;
export const importedHorse = family({
  id: "imported-horse",
  name: "Horse · imported",
  description: "Continuous bay horse skin, articulated mouth and fitted quadruped motion.",
  tags: ["horse", "лошадь", "imported", "Mint", "equine", "bay", "mare", "stallion"],
  schema,
  examples: [
    example("Bay", "Bright bay with black points and a white blaze."),
    example("Grey", "Flea-bitten grey with a pale mane.", {
      base: 0xbdb6aa,
      dark: 0x575453,
      maneColor: 0x817b74,
      blaze: 0.07,
      fluff: 0.56,
      variation: 0.83,
      height: 1.48,
    }),
    example("Trail chestnut", "Copper coat, four socks and leather trail tack.", {
      base: 0xaa572b,
      dark: 0x653522,
      maneColor: 0x66341e,
      sock: 0.56,
      blaze: 0.6,
      saddle: true,
      blanket: true,
      width: 1.08,
    }),
  ],
});

export type Fit = (p: V) => V;
/** @param p - Calibrated dimensions. Extend only the back; do not stretch
 * the lips, the hooves or the eyes when the user lengthens the barrel. */
export function fit(p: ImportedHorse): Fit {
  const s = p.height / 1.5;
  return ([x, y, z]) => [
    s * x * (1 + (p.width - 1) * (1 - fade((y - 1.4) * 3.4))),
    s * y,
    s * (z + (p.length - 1) * (Math.max(-0.7, Math.min(0.32, z)) + 0.19)),
  ];
}
