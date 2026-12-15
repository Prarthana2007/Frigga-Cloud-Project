import { Finding, Summary } from "@acg/shared";
import { NormalizedContract, Operation } from "../types";

function stableId(rule: string, location: string): string {
  return `${rule}:${location}`.replace(/[^a-zA-Z0-9:_-]/g, "_");
}

function add(
  findings: Finding[],
  severity: Finding["severity"],
  changeType: Finding["changeType"],
  location: string,
  rule: string,
  explanation: string,
  oldValue?: unknown,
  newValue?: unknown,
) {
  findings.push({ id: stableId(rule, location), severity, changeType, location, rule, explanation, oldValue, newValue });
}

function comparable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(comparable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${comparable(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

function schemaDiff(a: unknown, b: unknown, location: string, findings: Finding[]) {
  if (comparable(a) === comparable(b)) return;
  const av = a as Record<string, unknown>;
  const bv = b as Record<string, unknown>;
  const typeA = av?.type;
  const typeB = bv?.type;
  if (typeA !== typeB) {
    add(findings, "breaking", "schema", location, "schema.type", "Schema type changed", typeA, typeB);
    return;
  }
  if (av?.format !== bv?.format) {
    add(findings, "breaking", "schema", location, "schema.format", "Schema format changed", av?.format, bv?.format);
  }
  if (av?.nullable !== bv?.nullable) {
    add(findings, av?.nullable === true && bv?.nullable === false ? "breaking" : "non-breaking", "schema", location,
      "schema.nullable", "Schema nullable behavior changed", av?.nullable, bv?.nullable);
  }
  if (JSON.stringify(av?.enum) !== JSON.stringify(bv?.enum)) {
    add(findings, "breaking", "schema", location, "schema.enum", "Schema enum changed", av?.enum, bv?.enum);
  }
  for (const key of ["minimum", "maximum", "minLength", "maxLength", "pattern", "default"]) {
    if (JSON.stringify(av?.[key]) !== JSON.stringify(bv?.[key])) {
      add(findings, "non-breaking", "schema", location, `schema.${key}`, `Schema ${key} changed`, av?.[key], bv?.[key]);
    }
  }
  const requiredA = new Set((av?.required as string[]) || []);
  const requiredB = new Set((bv?.required as string[]) || []);
  const propertiesA = (av?.properties || {}) as Record<string, unknown>;
  const propertiesB = (bv?.properties || {}) as Record<string, unknown>;
  for (const name of new Set([...Object.keys(propertiesA), ...Object.keys(propertiesB)])) {
    const propertyLocation = `${location}.properties.${name}`;
    if (!(name in propertiesA)) {
      add(findings, "non-breaking", "schema", propertyLocation, "schema.property.added", "Property added", undefined, propertiesB[name]);
    } else if (!(name in propertiesB)) {
      add(findings, "breaking", "schema", propertyLocation, "schema.property.removed", "Property removed", propertiesA[name]);
    } else {
      schemaDiff(propertiesA[name], propertiesB[name], propertyLocation, findings);
      if (!requiredA.has(name) && requiredB.has(name)) {
        add(findings, "breaking", "schema", propertyLocation, "schema.property.required", "Property became required", false, true);
      } else if (requiredA.has(name) && !requiredB.has(name)) {
        add(findings, "non-breaking", "schema", propertyLocation, "schema.property.optional", "Property became optional", true, false);
      }
    }
  }
  if (av?.items && bv?.items) schemaDiff(av.items, bv.items, `${location}.items`, findings);
}

function operationDiff(a: Operation, b: Operation, findings: Finding[]) {
  const base = `${a.method} ${a.path}`;
  for (const p of a.parameters) {
    const q = b.parameters.find((x) => x.name === p.name && x.in === p.in);
    const location = `${base} parameter ${p.in}.${p.name}`;
    if (!q) {
      add(findings, "breaking", "parameter", location, "parameter.removed", "Parameter removed", p);
    } else {
      if (p.required && !q.required) {
        add(findings, "breaking", "parameter", location, "parameter.required", "Parameter became optional", true, false);
      }
      schemaDiff(p.schema, q.schema, location, findings);
    }
  }
  for (const p of b.parameters) {
    if (!a.parameters.some((x) => x.name === p.name && x.in === p.in)) {
      add(findings, p.required ? "breaking" : "non-breaking", "parameter",
        `${base} parameter ${p.in}.${p.name}`, "parameter.added",
        p.required ? "Required parameter added" : "Optional parameter added", undefined, p);
    }
  }
  if (a.requestBody || b.requestBody) {
    if (!a.requestBody) {
      add(findings, "breaking", "request-body", base, "request-body.added", "Request body introduced", undefined, b.requestBody);
    } else if (!b.requestBody) {
      add(findings, "breaking", "request-body", base, "request-body.removed", "Request body removed", a.requestBody);
    } else {
      if (a.requestBody.required && !b.requestBody.required) {
        add(findings, "breaking", "request-body", base, "request-body.required", "Request body became optional", true, false);
      }
      for (const media of Object.keys(a.requestBody.content)) {
        if (!b.requestBody.content[media]) {
          add(findings, "breaking", "request-body", `${base} ${media}`, "request-body.media.removed", "Request media type removed", media);
        } else {
          schemaDiff(a.requestBody.content[media].schema, b.requestBody.content[media].schema, `${base} ${media}`, findings);
        }
      }
      for (const media of Object.keys(b.requestBody.content)) {
        if (!a.requestBody.content[media]) {
          add(findings, "non-breaking", "request-body", `${base} ${media}`, "request-body.media.added", "Request media type added", undefined, media);
        }
      }
    }
  }
  for (const code of Object.keys(a.responses)) {
    if (!b.responses[code]) {
      add(findings, "breaking", "response", `${base} response ${code}`, "response.removed", "Response status removed", a.responses[code]);
    } else {
      for (const media of Object.keys(a.responses[code].content)) {
        if (!b.responses[code].content[media]) {
          add(findings, "breaking", "response", `${base} response ${code} ${media}`, "response.media.removed", "Response media type removed");
        } else {
          schemaDiff(a.responses[code].content[media].schema, b.responses[code].content[media].schema,
            `${base} response ${code} ${media}`, findings);
        }
      }
    }
  }
  for (const code of Object.keys(b.responses)) {
    if (!a.responses[code]) {
      add(findings, "non-breaking", "response", `${base} response ${code}`, "response.added", "Response status added", undefined, b.responses[code]);
    }
  }
}

export function compareContracts(baseline: NormalizedContract, candidate: NormalizedContract) {
  const findings: Finding[] = [];
  const baselineOps = new Map(baseline.operations.map((x) => [x.id, x]));
  const candidateOps = new Map(candidate.operations.map((x) => [x.id, x]));
  for (const [id, operation] of baselineOps) {
    const next = candidateOps.get(id);
    if (!next) add(findings, "breaking", "endpoint", id, "operation.removed", "Operation removed", operation);
    else operationDiff(operation, next, findings);
  }
  for (const [id, operation] of candidateOps) {
    if (!baselineOps.has(id)) add(findings, "non-breaking", "endpoint", id, "operation.added", "Operation added", undefined, operation);
  }
  if (baseline.title !== candidate.title) {
    add(findings, "informational", "metadata", "info.title", "metadata.title", "Contract title changed", baseline.title, candidate.title);
  }
  if (baseline.version !== candidate.version) {
    add(findings, "informational", "metadata", "info.version", "metadata.version", "Contract version changed", baseline.version, candidate.version);
  }
  findings.sort((a, b) => a.location.localeCompare(b.location) || a.rule.localeCompare(b.rule));
  const summary: Summary = { total: findings.length, breaking: 0, nonBreaking: 0, informational: 0, byChangeType: {} };
  for (const finding of findings) {
    if (finding.severity === "breaking") summary.breaking++;
    else if (finding.severity === "non-breaking") summary.nonBreaking++;
    else summary.informational++;
    summary.byChangeType[finding.changeType] = (summary.byChangeType[finding.changeType] || 0) + 1;
  }
  return { findings, summary };
}
