// Helpers for reading an artifact's agent-declared action buttons.
//
// An agent that can act on the reviewer's behalf (open the task's projects in
// an IDE, rerun a build, regenerate a screenshot) declares that in the file it
// writes: one `<script type="application/json" data-lavish-actions>` registry
// holding `[{ "id": "...", "label": "...", "message": "..." }]`. The chrome
// shows each entry as a toolbar button. A click sends the entry's `message` to
// the agent through the ordinary prompt channel, the same one "Send to Agent"
// uses, as a prompt with `tag: "action"`. Nothing runs in the browser: the
// agent reads the message in `lavish-axi poll` and does the work itself.
//
// The registry is ordinary artifact content, so it survives a reload and an
// export, and a reload that drops it clears the buttons.
//
// Every helper here is serialized wholesale into the artifact SDK bundle by
// `createSdkJs`, so each one may only reference its own arguments, browser
// globals, or its sibling exports from this module. Every export must be a
// function: `serializeModuleHelpers` throws on anything else.

// Caps, in one place so the SDK and the chrome's re-validation agree. The
// chrome receives them through the session JSON.
export function artifactActionLimits() {
  return {
    // A toolbar has room for a few buttons, not a menu.
    entries: 3,
    // Bounds what is examined, not what is accepted, so a huge registry cannot
    // hold the main thread.
    rawEntries: 64,
    id: 40,
    label: 48,
    message: 2000,
  };
}

// One entry, or null when it cannot be honored as written. The id is the
// stable handle an agent matches on, so it is never repaired: an id that is
// empty, too long, or not `[A-Za-z0-9_-]` drops the entry. The label is
// display text (whitespace collapsed, truncated); the message is sent verbatim
// apart from trimming and must fit the cap whole, because a truncated
// instruction is worse than none.
export function normalizeArtifactAction(raw) {
  const limits = artifactActionLimits();
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id || id.length > limits.id || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  const message = typeof raw.message === "string" ? raw.message.trim() : "";
  if (!message || message.length > limits.message) return null;
  let label = typeof raw.label === "string" ? raw.label.replace(/\s+/g, " ").trim() : "";
  if (!label) label = id;
  if (label.length > limits.label) label = label.slice(0, limits.label - 1).trimEnd() + "…";
  return { id, label, message };
}

// The registry as an ordered, de-duplicated list. Accepts the bare array or an
// object carrying it as `actions`.
export function normalizeArtifactActions(value) {
  const limits = artifactActionLimits();
  const list = Array.isArray(value) ? value : value && Array.isArray(value.actions) ? value.actions : [];
  const actions = [];
  const seen = new Set();
  let examined = 0;
  for (const raw of list) {
    if (examined >= limits.rawEntries || actions.length >= limits.entries) break;
    examined += 1;
    const action = normalizeArtifactAction(raw);
    if (!action || seen.has(action.id)) continue;
    seen.add(action.id);
    actions.push(action);
  }
  return actions;
}

// Read the first `script[data-lavish-actions]` registry in `doc`. A missing or
// malformed registry yields no actions rather than an error: a broken registry
// costs the reviewer the buttons, never the review.
export function readArtifactActions(doc) {
  const script = doc && doc.querySelector ? doc.querySelector("script[data-lavish-actions]") : null;
  if (!script) return [];
  let parsed;
  try {
    parsed = JSON.parse(String(script.textContent || ""));
  } catch {
    return [];
  }
  return normalizeArtifactActions(parsed);
}
