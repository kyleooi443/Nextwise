import assert from "node:assert/strict";
import test from "node:test";
import { focusSecondsLeft } from "./focus-timer.ts";

const start = Date.parse("2026-12-21T10:00:00Z");
const session = { startedAt: new Date(start).toISOString(), plannedMinutes: 5, pausedSeconds: 0 };

test("a delayed tick catches up to the elapsed time and stops at zero", () => {
  assert.equal(focusSecondsLeft(session, start + 125_500), 175);
  assert.equal(focusSecondsLeft(session, start + 299_999), 1);
  assert.equal(focusSecondsLeft(session, start + 480_000), 0);
});

test("paused time is excluded during and after a pause", () => {
  const paused = { ...session, pausedAt: new Date(start + 10_000).toISOString() };
  assert.equal(focusSecondsLeft(paused, start + 90_500), 290);
  const resumed = { ...session, pausedSeconds: 80.5 };
  assert.equal(focusSecondsLeft(resumed, start + 90_500), 290);
  assert.equal(focusSecondsLeft(resumed, start + 91_500), 289);
});
