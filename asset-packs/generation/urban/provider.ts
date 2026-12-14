import type { Provider } from "../contracts";
import { assetResult } from "../resolver/assets";
import { projectStreet } from "./projection";
import { pavingProvider } from "./forecourt";

/** The Director cannot supply an opaque graph via arbitrary parameters.
 * Only the local route planner asks this provider for typed street output.
 * A host can register another compatible role without changing that planner. */
export const routeProviders: readonly Provider[] = [
  pavingProvider,
  {
    id: "routes:network",
    classes: ["road", "bridge", "junction", "interchange"],
    build(request) {
      const { route } = request;
      if (!route)
        return Promise.resolve({
          issue: {
            code: "unsupported",
            message: "Draw a road line to request a route",
            source: request.id,
          },
        });
      const { meshes, joins, gaps, grade, ports } = projectStreet(
        route,
        request.context ?? {},
        request.lod,
        request.signal,
      );
      const bounds = route.nodes.map((n) => n.y);
      return Promise.resolve(
        assetResult(
          request,
          "routes:network",
          {
            width: Math.max(...route.links.map((e) => e.width)),
            rise: Math.max(...bounds) - Math.min(...bounds),
            grade,
            joins,
            exits: ports.filter((e) => e.surface === "road").length,
            ramps: route.links.filter((e) => e.use === "ramp").length,
            ...(gaps.length && { clearance: Math.min(...gaps.map((g) => g.metres)) }),
          },
          meshes,
        ),
      );
    },
  },
];
