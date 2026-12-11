import { readFileSync } from "node:fs";
import { join } from "node:path";
import { env } from "node:process";
import { parseEnv } from "node:util";

/** Explicit operator installation for one OpenAI-compatible Chat Completions endpoint. */
export interface TranslatorConfig {
  /** Full HTTPS API endpoint, or HTTP on a literal loopback address. */
  readonly endpoint: string;
  /** Opaque ID supplied by the operator's provider. */
  readonly model: string;
  /** Optional Authorization header secret. A provided empty key is a configuration error. */
  readonly bearer?: string | undefined;
  /** Provider-supported reasoning effort. Omission preserves the provider default. */
  readonly reasoningEffort?: string | undefined;
  /** Requested output token budget, including reasoning tokens when counted by the provider. */
  readonly maxTokens?: number | undefined;
  /** Name of the budget field accepted by the chosen endpoint. */
  readonly maxTokensParam?: string | undefined;
  /** Request JSON object mode when enabled. Generated content still needs strict admission. */
  readonly jsonMode?: boolean | undefined;
  /** Optional sampling temperature in [0, 2]. */
  readonly temperature?: number | undefined;
  /** Optional nucleus sampling probability in [0, 1]. */
  readonly topP?: number | undefined;
}

type Environment = Readonly<Record<string, string | undefined>>;
const prefix = "SCENURGY_TRANSLATOR_";

/** Fixed operator-facing diagnostics contain field names and ranges only, even for invalid URLs. */
export class TranslatorConfigurationError extends Error {}

/** @param directory - Repository root owned by the running Node host.
 * @param overrides - Explicit process environment, which takes precedence over both local files.
 * @returns Only translator settings. Node's parser preserves literal secret values (including `$`),
 * never writes into process.env and never emits Vite environment debug output. */
export function translatorEnvironment(
  directory: string,
  overrides: Environment = env,
): Environment {
  const selected: Record<string, string> = {};
  const apply = (source: object) => {
    const entries: [string, unknown][] = Object.entries(source);
    for (const [key, value] of entries)
      if (key.startsWith(prefix) && typeof value === "string") selected[key] = value;
  };
  for (const name of [".env", ".env.local"]) {
    try {
      apply(parseEnv(readFileSync(join(directory, name), "utf8")));
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") continue;
      throw new TranslatorConfigurationError("Cannot read the repository's " + name + " file.");
    }
  }
  apply(overrides);
  return selected;
}

/** @param raw - Trusted explicit endpoint or API base. @returns An absolute target with fixed origin,
 * free of implicit credentials, fragment and query. A malformed URL must never appear in an error. */
function endpointUrl(raw: string): URL {
  const url = URL.parse(raw);
  if (
    !url ||
    raw.length > 4096 ||
    /\s/u.test(raw) ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname))
    ) ||
    url.username ||
    url.password ||
    raw.includes("?") ||
    raw.includes("#")
  )
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_BASE_URL or URL requires HTTPS (HTTP on literal loopback) without credentials, query or fragment.",
    );
  return url;
}

/** @param raw - Optional decimal setting from an environment file or shell. @returns A number
 * for the same bounds check as programmatic configuration, with malformed text represented by NaN. */
function optionalNumber(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  return /^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/u.test(raw) ? Number(raw) : NaN;
}

/** @param source - Host-owned environment. @returns An explicit installation or undefined when disabled.
 * The old full-URL and bearer names remain valid. Conflicting alternatives cannot select a target silently. */
export function translatorConfig(source: Environment): TranslatorConfig | undefined {
  const {
    SCENURGY_TRANSLATOR_URL: fullUrl,
    SCENURGY_TRANSLATOR_BASE_URL: baseUrl,
    SCENURGY_TRANSLATOR_MODEL: model,
    SCENURGY_TRANSLATOR_API_KEY: apiKey,
    SCENURGY_TRANSLATOR_BEARER: bearer,
    SCENURGY_TRANSLATOR_REASONING_EFFORT: reasoningEffort,
    SCENURGY_TRANSLATOR_MAX_TOKENS: tokens,
    SCENURGY_TRANSLATOR_MAX_TOKENS_PARAM: maxTokensParam,
    SCENURGY_TRANSLATOR_JSON_MODE: json,
    SCENURGY_TRANSLATOR_TEMPERATURE: temperature,
    SCENURGY_TRANSLATOR_TOP_P: topP,
  } = source;
  // A deadline alone has always been allowed on a host that has no installed translator.
  if (
    !Object.keys(source).some(
      (key) =>
        key.startsWith(prefix) &&
        key !== "SCENURGY_TRANSLATOR_TIMEOUT_MS" &&
        source[key] !== undefined,
    )
  )
    return undefined;
  if (fullUrl !== undefined && baseUrl !== undefined)
    throw new TranslatorConfigurationError(
      "Set either SCENURGY_TRANSLATOR_BASE_URL or SCENURGY_TRANSLATOR_URL.",
    );
  if (apiKey !== undefined && bearer !== undefined)
    throw new TranslatorConfigurationError(
      "Set either SCENURGY_TRANSLATOR_API_KEY or SCENURGY_TRANSLATOR_BEARER.",
    );
  let endpoint = baseUrl ?? fullUrl;
  if (!model || !endpoint)
    throw new TranslatorConfigurationError("Set SCENURGY_TRANSLATOR_MODEL and a translator URL.");
  if (baseUrl !== undefined) {
    const url = endpointUrl(baseUrl);
    url.pathname = url.pathname.replace(/\/+$/u, "") + "/chat/completions";
    endpoint = url.href;
  }
  if (json !== undefined && json !== "true" && json !== "false")
    throw new TranslatorConfigurationError("SCENURGY_TRANSLATOR_JSON_MODE must be true or false.");
  return {
    endpoint,
    model,
    bearer: apiKey ?? bearer,
    reasoningEffort,
    maxTokens: optionalNumber(tokens),
    maxTokensParam,
    jsonMode: json === "true",
    temperature: optionalNumber(temperature),
    topP: optionalNumber(topP),
  };
}

/** @param config - Operator choices from a trusted caller or environment.
 * @returns The validated target, header credential and whitelisted wire fields. Omitted optional
 * sampling/format controls must stay absent because some reasoning models reject those fields. */
export function chatCompletionSettings(config: TranslatorConfig) {
  const { model, bearer, reasoningEffort, temperature, topP } = config;
  const url = endpointUrl(config.endpoint);
  if (!model.trim() || model.length > 128)
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_MODEL must contain 1 to 128 characters.",
    );
  if (bearer !== undefined && !/^[\x21-\x7e]{1,4096}$/u.test(bearer))
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_API_KEY or BEARER must contain 1 to 4096 visible ASCII characters.",
    );
  if (
    reasoningEffort !== undefined &&
    !["none", "minimal", "low", "medium", "high", "xhigh"].includes(reasoningEffort)
  )
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_REASONING_EFFORT must be none, minimal, low, medium, high or xhigh.",
    );
  const maxTokens = config.maxTokens ?? 4096,
    tokenField = config.maxTokensParam ?? "max_tokens";
  if (!Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > 65_536)
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_MAX_TOKENS must be an integer from 1 to 65536.",
    );
  if (tokenField !== "max_tokens" && tokenField !== "max_completion_tokens")
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_MAX_TOKENS_PARAM must be max_tokens or max_completion_tokens.",
    );
  if (temperature !== undefined && !(temperature >= 0 && temperature <= 2))
    throw new TranslatorConfigurationError(
      "SCENURGY_TRANSLATOR_TEMPERATURE must be between 0 and 2.",
    );
  if (topP !== undefined && !(topP >= 0 && topP <= 1))
    throw new TranslatorConfigurationError("SCENURGY_TRANSLATOR_TOP_P must be between 0 and 1.");
  return {
    url,
    bearer,
    parameters: {
      model,
      stream: false,
      [tokenField]: maxTokens,
      ...(reasoningEffort !== undefined && { reasoning_effort: reasoningEffort }),
      ...(config.jsonMode && { response_format: { type: "json_object" } }),
      ...(temperature !== undefined && { temperature }),
      ...(topP !== undefined && { top_p: topP }),
    },
  };
}
