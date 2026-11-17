import assert from "node:assert/strict";
import test from "node:test";

import {
  artifactActionLimits,
  normalizeArtifactAction,
  normalizeArtifactActions,
  readArtifactActions,
} from "../src/artifact-actions.js";

function docWith(text) {
  return {
    querySelector(selector) {
      if (selector !== "script[data-lavish-actions]" || text === null) return null;
      return { textContent: text };
    },
  };
}

test("a well-formed action keeps its id, label, and message", () => {
  assert.deepEqual(
    normalizeArtifactAction({
      id: "open-ide",
      label: "  Open in   Xcode / Android Studio ",
      message: "  Run open -a Xcode.  ",
    }),
    { id: "open-ide", label: "Open in Xcode / Android Studio", message: "Run open -a Xcode." },
  );
});

test("an action id is never repaired, and a missing label falls back to the id", () => {
  assert.equal(normalizeArtifactAction({ id: "has space", message: "x" }), null);
  assert.equal(normalizeArtifactAction({ id: "", message: "x" }), null);
  assert.equal(normalizeArtifactAction({ id: "a".repeat(artifactActionLimits().id + 1), message: "x" }), null);
  assert.equal(normalizeArtifactAction({ id: "ok" }), null, "an action with no message asks for nothing");
  assert.deepEqual(normalizeArtifactAction({ id: "ok", message: "go" }), { id: "ok", label: "ok", message: "go" });
});

test("an over-long message is refused whole rather than truncated", () => {
  const max = artifactActionLimits().message;
  assert.equal(normalizeArtifactAction({ id: "x", message: "m".repeat(max + 1) }), null);
  assert.equal(normalizeArtifactAction({ id: "x", message: "m".repeat(max) })?.message.length, max);
});

test("an over-long label is shortened with an ellipsis", () => {
  const max = artifactActionLimits().label;
  const action = normalizeArtifactAction({ id: "x", label: "L".repeat(max + 10), message: "go" });
  assert.equal(action?.label.length, max);
  assert.ok(action?.label.endsWith("…"));
});

test("the registry drops duplicates and caps the number of buttons", () => {
  const { entries } = artifactActionLimits();
  const list = [
    { id: "a", message: "1" },
    { id: "a", message: "duplicate" },
    ...Array.from({ length: entries + 2 }, (_, index) => ({ id: "n" + index, message: "m" })),
  ];
  const actions = normalizeArtifactActions(list);
  assert.equal(actions.length, entries);
  assert.equal(actions[0].message, "1");
  assert.deepEqual(normalizeArtifactActions({ actions: [{ id: "b", message: "2" }] }), [
    { id: "b", label: "b", message: "2" },
  ]);
  assert.deepEqual(normalizeArtifactActions("nope"), []);
});

test("reading the registry tolerates a missing or malformed script", () => {
  assert.deepEqual(readArtifactActions(docWith(null)), []);
  assert.deepEqual(readArtifactActions(docWith("{not json")), []);
  assert.deepEqual(readArtifactActions(null), []);
  assert.deepEqual(readArtifactActions(docWith('[{"id":"open-ide","label":"Open","message":"Do it"}]')), [
    { id: "open-ide", label: "Open", message: "Do it" },
  ]);
});
