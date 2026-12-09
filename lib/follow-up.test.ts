import assert from "node:assert/strict";
import { test } from "node:test";
import { followUpSlot, followUpTitle, needsFollowUp } from "./follow-up";

// Si lancia con: pnpm test

test("follow up 24 ore prima, 15 minuti, solo per Demo e Post demo", () => {
  const demo = new Date("2026-12-11T10:00:00.000Z");
  const slot = followUpSlot(demo, Date.parse("2026-12-09T09:00:00.000Z"));
  assert.equal(slot?.start.toISOString(), "2026-12-10T10:00:00.000Z");
  assert.equal(slot?.end.toISOString(), "2026-12-10T10:15:00.000Z");
  assert.ok(needsFollowUp("demo") && needsFollowUp("post_demo"));
  assert.ok(!needsFollowUp("custom") && !needsFollowUp(undefined));
});

test("appuntamento fissato a meno di 24 ore: niente follow up", () => {
  const demo = new Date("2026-12-10T08:00:00.000Z");
  assert.equal(
    followUpSlot(demo, Date.parse("2026-12-09T09:00:00.000Z")),
    null,
  );
});

test("titolo del follow up", () => {
  assert.equal(
    followUpTitle("Demo con Autoscuola Rossi"),
    "Follow up: conferma demo con Autoscuola Rossi",
  );
  assert.equal(
    followUpTitle("Post demo con Autoscuola Rossi"),
    "Follow up: conferma post demo con Autoscuola Rossi",
  );
});
