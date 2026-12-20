/**
 * Pathfindr Custom Birth-Sky Tee Template Registry (Pluggable Layer)
 * ==================================================================
 * Keeps artwork templates cleanly decoupled from personalization parsing,
 * geocoding, Printify API orchestration, and fulfillment queues.
 */
import v6 from "./v6.mjs";

const REGISTRY = new Map([
  ["v6", v6],
]);

export const DEFAULT_TEMPLATE_ID = "v6";

export function listTeeTemplates() {
  return Array.from(REGISTRY.keys());
}

export function getTeeTemplate(templateId = DEFAULT_TEMPLATE_ID) {
  const key = String(templateId || DEFAULT_TEMPLATE_ID).trim().toLowerCase();
  const tpl = REGISTRY.get(key);
  if (!tpl) {
    throw new Error(
      `Unknown tee template "${templateId}". Registered templates: ${listTeeTemplates().join(", ")}`
    );
  }
  return tpl;
}
