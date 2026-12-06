import test from "node:test";
import assert from "node:assert/strict";
import { scanSecrets } from "../src/secrets.ts";

test("blocks OpenAI and GitHub tokens", () => {
  assert.deepEqual(scanSecrets("key is sk-abcdefghij1234567890"), ["openai-key"]);
  assert.deepEqual(scanSecrets("token ghp_abcdefghij1234567890"), ["github-token"]);
});

test("allows plain memory text", () => {
  assert.deepEqual(scanSecrets("Hanson prefers TypeScript and Chinese-first docs"), []);
});
