import test from "node:test";
import assert from "node:assert/strict";
import { detect } from "../src/detect.ts";

test("detect returns all known harnesses with a status", () => {
  const rows = detect();
  assert.ok(rows.length >= 7);
  assert.ok(rows.some((r) => r.name === "claude-code"));
  assert.ok(rows.some((r) => r.name === "dsh"));
  for (const r of rows) assert.equal(typeof r.installed, "boolean");
});
