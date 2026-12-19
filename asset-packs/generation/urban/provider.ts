import type { Provider } from "../contracts";
import { assetResult } from "../resolver/assets";
import { projectStreet } from "./projection";
import { projectTram } from "./transit-stock";
import { fitCurbStops } from "./tram-stop-access";
import { croftProvider } from "./croft";
import { toolStoreProvider } from "./tool-store";
import { pavingProvider } from "./forecourt";
import { sportsCourtProvider } from "./sports/stock";
import { fitnessGroundProvider } from "./sports/fitness-stock";

/** The Director cannot supply an opaque graph via arbitrary parameters.
 * Only the local route planner asks this provider for typed street output.
 * A host can register another compatible role without changing that planner. */
export const routeProviders: readonly Provider[] = [
  pavingProvider,
  croftProvider,
  toolStoreProvider,
  sportsCourtProvider,
  fitnessGroundProvider,
  {
    id: "routes:network",
    eras: ["medieval"],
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
        request,
      );
      const detail = request.context?.urbanDetail ?? 1;
      const stops = request.classId === "road" && request.context?.era !== "medieval"
        ? fitCurbStops(route, meshes, ports, request.lod, detail, route.curbRecovery) : [];
      const transit = route.tram && projectTram(route.tram, request.lod, detail, stops);
      const bounds = route.nodes.map((n) => n.y);
      return Promise.resolve(
        assetResult(
          request,
          "routes:network",
          {
            width: Math.max(...route.links.map((e) => e.width)),
            rise: Math.max(...bounds) - Math.min(...bounds),
            grade,
            ...(transit && {
              tram: true,
              ...(route.links.some((l) => l.transitOnly) && {
                tramOnly: route.links.length === 1,
                tramPorts: ports.filter((p) => p.surface === "tram").length,
              }),
              tramHeight: transit.rise,
              tramCorridor: route.tram.map((t) => t.id).join(" / "),
              tramStops: transit.stops,
              tramPiers: transit.piers,
              tramTurnbacks: transit.turnbacks,
              tramTerminals: route.tram.reduce(
                (n, t) => n + Number(!!t.terminalA) + Number(!!t.terminalB),
                0,
              ),
            }),
            joins,
            ...(route.turnBay && {turnBayEnd:route.turnBay.end,turnStorage:route.turnBay.storage,turnTaper:route.turnBay.taper}),
            ...(route.leftTurnPocketArm!==undefined && {junctionKind:"left-turn-pocket",turnArm:route.leftTurnPocketArm}),
            ...(route.refuge && { crossingKind: "median-refuge", crossingStages: 2, refugeEnd: route.refuge }),
            ...(route.nodes.some(n => n.roundaboutRadius !== undefined) && {
              junctionKind: "roundabout",
              ...(route.nodes.some(n=>n.roundaboutAnnular)&&{roundaboutStyle:"annular"}),
              circulationLanes: 1,
            }),
            ...(route.slipLane && { junctionKind: route.links.length === 3 ? "channelized-t" : "channelized-cross", rightTurnLaneWidth: route.slipLane.width }),
            // An outlet is still one arm; the two proven single-lane
            // sockets count separately only for the raised tram audit.
            exits: new Set(ports.filter((e) => e.surface === "road")
              .map((e) => e.id.replace(/\.motor\.(?:forward|reverse)$/, ""))).size,
            ...(ports.some((e) => e.id.endsWith(".motor.forward")) && {
              tramMotorPorts: ports.filter((e) => /\.motor\.(?:forward|reverse)$/.test(e.id)).length,
            }),
            ramps: route.links.filter((e) => e.use === "ramp").length,
            ...(gaps.length && { clearance: Math.min(...gaps.map((g) => g.metres)) }),
          },
          transit ? [...meshes, ...transit.meshes] : meshes,
        ),
      );
    },
  },
];
