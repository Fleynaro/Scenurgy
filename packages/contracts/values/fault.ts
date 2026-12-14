/** Boundary failure classifications, before semantic solving or physical validation. */
export type FaultCode = "InvalidRequirement" | "BudgetExceeded" | "UnknownVocabulary" | "PackageUnavailable" | "UnsupportedOperation" | "InvalidAsset";

/** Classified contract error with an RFC 6901 JSON Pointer to the failing input. */
export class ContractFault extends Error {
  /**
   * @param code - Boundary failure classification, not a feasibility conclusion.
   * @param path - JSON Pointer; empty string identifies the root.
   * @param message - Diagnostic reason without raw untrusted payloads.
   */
  public constructor(
    public readonly code: FaultCode,
    public readonly path: string,
    message: string,
    /** Qualified alternatives for an ambiguous symbol, when available. */
    public readonly candidates: readonly string[] = [],
  ) {
    super(message);
    this.name = "ContractFault";
  }
}

/**
 * Append one path segment, preserving slashes and tildes inside object keys.
 * @param parent - Existing JSON Pointer.
 * @param segment - Unescaped field or array index.
 * @returns Child pointer.
 */
export function childPath(parent: string, segment: string): string {
  return parent + "/" + segment.replaceAll("~", "~0").replaceAll("/", "~1");
}
