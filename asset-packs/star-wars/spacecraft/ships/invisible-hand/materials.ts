import { hullFinishes } from "../../shared/finishes";

// Recesses carry deep blue shadows even in the gallery's diffuse studio light.
const paintwork = {
  shell: { rgb: 0x96969a, roughness: 0.62, metallic: 0.21 },
  pale: { rgb: 0xa6a5a7, roughness: 0.64, metallic: 0.21 },
  ceramic: { rgb: 0xcecbcd, roughness: 0.58, metallic: 0.15 },
  dusk: { rgb: 0x888a90, roughness: 0.65, metallic: 0.19 },
  ash: { rgb: 0x737780, roughness: 0.59, metallic: 0.26 },
  slate: { rgb: 0x5a606a, roughness: 0.53, metallic: 0.32 },
  steel: { rgb: 0x434755, roughness: 0.45, metallic: 0.43 },
  trench: { rgb: 0x272b38, roughness: 0.62, metallic: 0.32 },
  carbon: { rgb: 0x111421, roughness: 0.8, metallic: 0.11 },
  gold: { rgb: 0xcdac48, roughness: 0.54, metallic: 0.27 },
  glass: { rgb: 0x182131, roughness: 0.29, metallic: 0.33 },
  window: { rgb: 0xffdf95, roughness: 0.3, emission: 1.22 },
  signal: { rgb: 0x9ecfea, roughness: 0.33, emission: 1.18 },
  ion: { rgb: 0xf08421, roughness: 0.32, emission: 1.68 },
  core: { rgb: 0xffdf83, roughness: 0.32, emission: 2.1 },
};
export const { extraSymbols, finishes, slots } = hullFinishes("ih-", paintwork, {
  separatist: [0x404887, 0x505a9a],
  blockade: [0x273966, 0x364878],
  graphite: [0x343a47, 0x444b58],
});
