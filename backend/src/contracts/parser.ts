import { parse as parseYaml } from "yaml";
import { NormalizedContract, Operation, Parameter } from "../types";

export class ContractValidationError extends Error {
  constructor(public details: { path: string; message: string }[]) {
    super(details.map((d) => `${d.path}: ${d.message}`).join(";"));
    this.name = "ContractValidationError";
  }
}

function parseSource(source: string, format: "json" | "yaml"): unknown {
  try {
    if (format === "json") return JSON.parse(source);
    return parseYaml(source, { uniqueKeys: true, maxAliasCount: 50 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid syntax";
    throw new ContractValidationError([{ path: "$", message }]);
  }
}

function resolveRef(ref: string, root: Record<string, unknown>): unknown {
  if (!ref.startsWith("#/")) {
    throw new ContractValidationError([{ path: "$ref", message: "Only local references are supported" }]);
  }
  let current: unknown = root;
  for (const part of ref.slice(2).split("/").map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"))) {
    if (!current || typeof current !== "object" || !(part in current)) {
      throw new ContractValidationError([{ path: "$ref", message: `Reference not found: ${ref}` }]);
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function dereference(value: unknown, root: Record<string, unknown>, seen = new Set<string>()): unknown {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => dereference(item, root, seen));
  const object = value as Record<string, unknown>;
  if (typeof object.$ref === "string") {
    if (seen.has(object.$ref)) return { $circular: object.$ref };
    return dereference(resolveRef(object.$ref, root), root, new Set(seen).add(object.$ref));
  }
  return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, dereference(item, root, seen)]));
}

function schema(value: unknown, root: Record<string, unknown>): unknown {
  return value ? dereference(value, root) : {};
}

function parameter(value: unknown, root: Record<string, unknown>): Parameter {
  const p = dereference(value, root) as Record<string, unknown>;
  return {
    name: String(p.name || ""),
    in: String(p.in || ""),
    required: Boolean(p.required) || p.in === "path",
    schema: schema(p.schema, root),
  };
}

function operation(
  method: string,
  path: string,
  op: Record<string, unknown>,
  pathItem: Record<string, unknown>,
  root: Record<string, unknown>,
  swagger: boolean,
): Operation {
  const rawParameters = [
    ...(Array.isArray(pathItem.parameters) ? pathItem.parameters : []),
    ...(Array.isArray(op.parameters) ? op.parameters : []),
  ];
  const parameterMap = new Map<string, Parameter>();
  for (const item of rawParameters) {
    const p = parameter(item, root);
    parameterMap.set(`${p.in}:${p.name}`, p);
  }

  let requestBody: Operation["requestBody"];
  let bodyParameter: Record<string, unknown> | undefined;
  for (const item of rawParameters) {
    const resolved = dereference(item, root) as Record<string, unknown>;
    if (resolved.in === "body") bodyParameter = resolved;
  }

  if (swagger && bodyParameter) {
    const consumes = (op.consumes as string[]) || (root.consumes as string[]) || ["application/json"];
    requestBody = {
      required: Boolean(bodyParameter.required),
      content: Object.fromEntries(consumes.map((media) => [media, { schema: schema(bodyParameter.schema, root) }])),
    };
  } else if (op.requestBody) {
    const rb = dereference(op.requestBody, root) as Record<string, unknown>;
    requestBody = {
      required: Boolean(rb.required),
      content: Object.fromEntries(
        Object.entries((rb.content || {}) as Record<string, unknown>).map(([media, value]) => [
          media,
          { schema: schema((value as Record<string, unknown>).schema, root) },
        ]),
      ),
    };
  }

  const responses = Object.fromEntries(
    Object.entries((op.responses || {}) as Record<string, unknown>).map(([code, value]) => {
      const response = dereference(value, root) as Record<string, unknown>;
      const content: Record<string, { schema: unknown }> = {};
      if (swagger) {
        const produces = (op.produces as string[]) || (root.produces as string[]) || ["application/json"];
        for (const media of produces) content[media] = { schema: schema(response.schema, root) };
      } else {
        for (const [media, mediaValue] of Object.entries((response.content || {}) as Record<string, unknown>)) {
          content[media] = { schema: schema((mediaValue as Record<string, unknown>).schema, root) };
        }
      }
      return [code, { description: response.description as string | undefined, content }];
    }),
  );

  return {
    id: `${method.toUpperCase()} ${path}`,
    path,
    method: method.toUpperCase(),
    summary: op.summary as string | undefined,
    parameters: [...parameterMap.values()],
    requestBody,
    responses,
  };
}

export function parseContract(source: string, format: "json" | "yaml"): NormalizedContract {
  const root = parseSource(source, format);
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    throw new ContractValidationError([{ path: "$", message: "Contract must be an object" }]);
  }
  const document = root as Record<string, unknown>;
  const swagger = document.swagger === "2.0";
  const openapi = typeof document.openapi === "string" ? document.openapi : "";
  const isOpenApi = /^3\.(0|1)\./.test(openapi);
  if (!swagger && !isOpenApi) {
    throw new ContractValidationError([
      { path: "openapi", message: "Supported versions are Swagger 2.0, OpenAPI 3.0, and OpenAPI 3.1" },
    ]);
  }
  const methods = ["get", "post", "put", "patch", "delete", "options", "head", "trace"];
  const operations: Operation[] = [];
  const basePath = swagger ? String(document.basePath || "") : "";
  for (const [rawPath, item] of Object.entries((document.paths || {}) as Record<string, unknown>)) {
    const pathItem = item as Record<string, unknown>;
    const path = swagger && basePath !== "/" ? `${basePath}${rawPath}` : rawPath;
    for (const method of methods) {
      if (pathItem[method] && typeof pathItem[method] === "object") {
        operations.push(operation(method, path, pathItem[method] as Record<string, unknown>, pathItem, document, swagger));
      }
    }
  }
  const info = (document.info || {}) as Record<string, unknown>;
  return {
    title: String(info.title || "Untitled"),
    version: String(info.version || "unversioned"),
    specVersion: swagger ? "swagger-2.0" : openapi.startsWith("3.1.") ? "openapi-3.1" : "openapi-3.0",
    operations,
    metadata: { description: info.description },
  };
}
