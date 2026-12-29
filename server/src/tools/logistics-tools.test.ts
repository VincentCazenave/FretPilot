import assert from "node:assert/strict";
import { test } from "node:test";
import { ChatController } from "../chat/chat.controller.js";
import { toolHandlers } from "./logistics-tools.js";

test("the screen and the assistant report the same late shipments", () => {
  const screen = new ChatController().shipments().filter((s) => s.late).map((s) => s.id);
  const assistant = toolHandlers.search_shipments({ late_only: true }).shipments.map((s) => s.id);
  assert.deepEqual(screen, assistant);
  assert.equal(screen.length, 8);
});

test("lateness follows the contract tolerance, not a fixed threshold", () => {
  const late = new Map(new ChatController().shipments().map((s) => [s.id, s.late]));
  assert.equal(late.get("FP-48302"), true); // 18 h, NordFret tolerates 12 h
  assert.equal(late.get("FP-48252"), false); // 4 h, within the 12 h tolerance
});
