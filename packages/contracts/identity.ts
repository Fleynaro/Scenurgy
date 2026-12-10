import { ContractFault } from "./fault";

declare const qualifiedBrand: unique symbol;
declare const localBrand: unique symbol;
declare const durableBrand: unique symbol;

/** Version-pinned vocabulary identity; labels are never identities. */
export type QualifiedSymbol = string & { readonly [qualifiedBrand]: true };
/** Request-scoped role, variable, constraint or shape key. */
export type LocalId = string & { readonly [localBrand]: true };
/** Opaque durable World identifier, distinct from catalog and local references. */
export type DurableId = string & { readonly [durableBrand]: true };

const qualified = /^[a-z][a-z0-9.-]{0,63}:[A-Za-z][A-Za-z0-9_.-]{0,127}$/u;
const local = /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/u;
const durable = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,191}$/u;

/** @param input - Unknown value. @param path - Source pointer. @returns Canonical symbol. */
export function parseSymbol(input: unknown, path: string): QualifiedSymbol {
  if (typeof input !== "string" || !qualified.test(input) || /[\r\n]/u.test(input)) {
    throw new ContractFault("InvalidRequirement", path, "Expected qualified catalog symbol");
  }
  return input as QualifiedSymbol;
}

/** @param input - Unknown value. @param path - Source pointer. @returns Request-local ID. */
export function parseLocalId(input: unknown, path: string): LocalId {
  if (typeof input !== "string" || !local.test(input) || /[\r\n]/u.test(input)) {
    throw new ContractFault("InvalidRequirement", path, "Expected request-local identifier");
  }
  return input as LocalId;
}

/** @param input - Unknown value. @param path - Source pointer. @returns Opaque durable ID. */
export function parseDurableId(input: unknown, path: string): DurableId {
  if (typeof input !== "string" || !durable.test(input) || /[\r\n]/u.test(input)) {
    throw new ContractFault("InvalidRequirement", path, "Expected durable identifier");
  }
  return input as DurableId;
}
