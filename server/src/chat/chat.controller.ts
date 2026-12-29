import { Body, Controller, Get, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { runClaudeAgent } from "./claude-agent.js";
import { runDemoAgent } from "./demo-agent.js";
import type { ChatTurn } from "./events.js";
import { DRAFTS } from "../tools/logistics-tools.js";
import { SHIPMENTS } from "../data/shipments.js";
import { delayHours, isLate } from "../tools/logistics-tools.js";

const MODE: "live" | "demo" = process.env.FRETPILOT_MODE === "demo" ? "demo" : "live";

@Controller("api")
export class ChatController {
  @Get("config")
  config() {
    return { mode: MODE };
  }

  @Get("shipments")
  shipments() {
    return SHIPMENTS.map((s) => ({ ...s, delayHours: delayHours(s), late: isLate(s) }));
  }

  @Get("drafts")
  drafts() {
    return DRAFTS;
  }

  @Post("drafts/:id/:decision")
  decide(@Param("id") id: string, @Param("decision") decision: string) {
    const d = DRAFTS.find((x) => x.id === id);
    if (!d || !["approve", "reject"].includes(decision)) return { ok: false };
    d.status = decision === "approve" ? "approved" : "rejected";
    return { ok: true, draft: d };
  }

  /** Réponse en streaming (Server-Sent Events) : texte, appels d'outils, brouillons. */
  @Post("chat")
  async chat(@Body() body: { messages: ChatTurn[] }, @Res() res: Response) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    const history = (body.messages ?? []).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim());
    const agent = MODE === "demo" ? runDemoAgent(history) : runClaudeAgent(history);
    for await (const event of agent) res.write(`data: ${JSON.stringify(event)}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "done", mode: MODE })}\n\n`);
    res.end();
  }
}
