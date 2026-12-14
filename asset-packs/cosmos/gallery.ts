import { stagedGallery, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { worldsGallery } from "./worlds";
import { standaloneWorlds } from "./worlds/inspection";
import { starlightGallery } from "./starlight";
import { deepSkyGallery } from "./deep-sky";
import { makeSystemGallery } from "./system";

// Only standalone bodies opt in to the Gallery source texture tier.
// The system composer still receives its exact schemas and default budgets.
const otherBodies: readonly GalleryBuilder[] = [...starlightGallery, ...deepSkyGallery];
const system = makeSystemGallery([...worldsGallery, ...otherBodies]);

// Let an independent body use the shared deep-space backdrop, not a
// second planet. An explicit 'starfield: false' on a system is a real
// editor choice; never replace it with an implicit decorative starfield.
// Only the top-level projection carries a stage, never its children.
export default Object.freeze(
  stagedGallery([...standaloneWorlds, ...otherBodies, system], (values, model) => ({
    profile: "orbit",
    sky:
      values.starfield === false || model.meshes.some((mesh) => mesh.background) ? "none" : "stars",
  })),
);
