import assert from "node:assert/strict";
import { test } from "node:test";
import { SHIPMENTS } from "../data/shipments.js";
import { toolHandlers } from "../tools/logistics-tools.js";
import { runDemoAgent } from "./demo-agent.js";

async function ask(id: string) {
  let text = "";
  let mail: string | undefined;
  for await (const ev of runDemoAgent([{ role: "user", content: `Pourquoi la ${id} est en retard ? Prépare un mail au client.` }])) {
    if (ev.type === "text") text += ev.delta;
    if (ev.type === "draft") mail = (ev.draft as { body: string }).body;
  }
  return { text, mail };
}

test("the scripted answer and email never call an undelivered shipment delivered", async () => {
  await Promise.all(SHIPMENTS.map(async (s) => {
    const { late } = toolHandlers.get_shipment({ shipment_id: s.id }) as { late: boolean };
    const { text, mail } = await ask(s.id);
    assert.equal(mail !== undefined, late, `${s.id}: an apology email only when late`);
    for (const out of [text, ...(mail ? [mail] : [])]) {
      assert.equal(out.includes("a été livrée"), s.status === "delivered", `${s.id}: ${out}`);
      assert.doesNotMatch(out, /undefined|null|Invalid/);
    }
  }));
});
