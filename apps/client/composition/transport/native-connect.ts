import { nativeConnectCatalog } from "../site/native-connect.edition";
import {
  nativeConnectDraft,
  nativeTerminalReceiptFields,
  normalizeNativeDemand,
  readNativeDemand,
  routeConnect,
} from "./native-connect-contract";
import { measureNativeConnection, type NativeConnectDemand } from "./native-connect-geometry";
import { makeNativeRoutePublisher } from "./native-route-publisher";

const v1 = makeNativeRoutePublisher<NativeConnectDemand>({
  catalog: nativeConnectCatalog,
  deployment: "reviewed-native-route-deployment",
  symbols: routeConnect,
  draft: nativeConnectDraft,
  read: readNativeDemand,
  restore: (record) => {
    const fields = nativeTerminalReceiptFields(record);
    return fields && normalizeNativeDemand(fields);
  },
  measure: measureNativeConnection,
});

/** The original exact dry reader and writer retain their archived meaning. */
export const nativeConnectSite = v1.siteReader;
export const nativeConnectGeneration = v1.generation;
export const reviewNativeConnection = v1.review;
export const restoreNativeConnection = v1.restore;
