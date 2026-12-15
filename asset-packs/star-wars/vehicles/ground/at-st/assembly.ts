import {
  rigidSkin,
  type GalleryGeometryQuality,
  type GalleryMesh,
  type GalleryModel,
  type GalleryStage,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { cabinId, cabinCatalog, cabinDetail, mul, type CabinSettings } from "./layout";
import { drawCabin } from "./interior";
import { drawRoof, roundRoofContact, shapeLiner } from "./roof";
import { survey } from "./survey";
import { sourceRig } from "./rig";
import { boardingPose, installedHatch, atStSeat, atStPassage } from "./access";

function setting(p: CabinSettings): GalleryStage {
  const s = p.scale;
  if (p.view < 2)
    return {
      profile: "deck",
      floor: "panel",
      sky: "day",
      intensity: 1.24,
      camera: [6.8 * s, 6.01 * s, 13.8 * s, 0, 4.71 * s, 0, 0.77],
    };
  const pose = boardingPose(
    p,
    p.rightSeat === 1 ? "right" : "left",
    p.hatch === 1 ? p.boarding : 0,
  );
  const eye: Vec3 = p.view === 2 ? pose.eye : mul([-0.109, 8.793, -0.452], s);
  const target: Vec3 =
    p.view === 2
      ? [eye[0] + pose.face[0] * s, eye[1] + pose.face[1] * s, eye[2] + pose.face[2] * s]
      : mul([0, 8.029, 0.974], s);
  return {
    profile: "interior",
    sky: "day",
    floor: "none",
    camera: [...eye, ...target, 1.27],
    intensity: 1,
    lights: [
      { at: mul([-0.38, 8.711, 0.287], s), color: 0xd6e4ff, intensity: 1.9, range: 2.4 * s },
      { at: mul([0.48, 8.501, 1.127], s), color: 0xffedd1, intensity: 1.2, range: 1.88 * s },
    ],
  };
}

/** The liner is generated in cabin drawing coordinates; its source shell
 * remains untouched. The walker uses an identity-bind skeleton in metres.
 * A parked projection is rigid, so the ordinary live Gallery hinge cannot
 * race the walk player's skinned head transform. */
const roundRoof = roundRoofContact();

export async function assembleAtSt(p: CabinSettings, quality: GalleryGeometryQuality) {
  const detail = cabinDetail(p.lod, quality),
    walk = p.view === 0;
  const liner = await fabricate(
    cabinId,
    [0, 0, 0],
    0,
    { ...p, standHeight: 0, padWidth: 1, padLength: 1, scale: 1 },
    cabinCatalog,
    { size: [3.42, 2.59, 3.4], nominal: [3.42, 2.59, 3.4] },
    (m) => {
      drawCabin(m, detail);
      drawRoof(m);
    },
  );
  const transform = (data: Float32Array, normals?: Float32Array) => {
    shapeLiner(data, normals);
    for (let i = 0; i < data.length; i++) data[i] = Number(data[i]) * p.scale;
  };
  const linerContact = new Float32Array(liner.contact.length + roundRoof.length);
  linerContact.set(liner.contact, 0);
  linerContact.set(roundRoof, liner.contact.length);
  transform(linerContact);
  const cabin = liner.meshes.map((mesh): GalleryMesh => {
    transform(mesh.positions, mesh.normals);
    const button = mesh.material === cabinCatalog.key("finish.emblem");
    const display = mesh.material === cabinCatalog.key("finish.light");
    const pad = mesh.material === cabinCatalog.key("finish.joint");
    return {
      ...mesh,
      ...(button ? { color: [0.89, 0.16, 0.07], emission: p.glow * 0.35 } : {}),
      ...(display ? { emission: p.glow * 0.66 } : {}),
      ...(walk
        ? { skin: rigidSkin(mesh.positions.length / 3, 11) }
        : display || button
          ? {}
          : { stock: pad ? "rubber" : "metal", stockStrength: 0.39 }),
    };
  });
  const shell = survey(p, quality, walk);
  const meshes = [...shell, ...cabin];
  const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  const meshBytes = meshes.reduce(
    (n, m) =>
      n +
      m.indices.byteLength +
      m.positions.byteLength +
      (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) +
      (m.skin ? m.skin.indices.byteLength + m.skin.weights.byteLength : 0),
    0,
  );
  const model: GalleryModel = {
    meshes,
    ...(walk ? { rig: sourceRig(p.scale) } : { mechanisms: installedHatch(p) }),
    stage: setting(p),
    facts: {
      Triangles: triangles,
      "Mesh bytes": meshBytes,
      "Source triangles": 27694,
      "Shell triangles": shell.reduce((n, m) => n + m.indices.length / 3, 0),
      LOD: p.lod,
      "Rig joints": walk ? 27 : 0,
      "Original channels": walk ? 29 : 0,
      Access: walk ? "Park to board" : "Roof hatch",
      Seats: 2,
      Credit: "Quiznos323 · CC BY-NC-SA 4.0",
    },
  };
  return {
    model,
    linerContact,
    entrance: atStPassage(p),
    seats: [atStSeat(p, "left"), atStSeat(p, "right")],
  };
}
