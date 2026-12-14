import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { DRAFTS, TOOL_DEFS, runTool } from "../tools/logistics-tools.js";
import { DEMO_NOW } from "../data/shipments.js";
import type { ChatEvent, ChatTurn } from "./events.js";

const MODEL = "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 8;

const SYSTEM = `Tu es FretPilot, l'assistant des opérateurs d'un transporteur.
Date du jour : ${DEMO_NOW.slice(0, 10)}.

Tu réponds en français, de façon brève et factuelle, à partir des données renvoyées par les outils.
Ne devine jamais un chiffre : si une information manque, appelle l'outil adapté ou dis ce qui manque.
Cite toujours l'identifiant des expéditions (ex. FP-48213).
Quand on te demande d'écrire au client, rédige le mail puis enregistre-le avec prepare_email_draft.
Tu ne peux pas envoyer de mail : précise que le brouillon attend la validation de l'opérateur.
Mets en forme avec des listes courtes et du gras pour les chiffres clés.`;

const tools: Anthropic.Beta.BetaTool[] = TOOL_DEFS.map((t) => ({
  name: t.name,
  description: t.description,
  input_schema: z.toJSONSchema(t.schema) as Anthropic.Beta.BetaTool["input_schema"],
  eager_input_streaming: true
}));

/**
 * Boucle d'agent manuelle (Messages API) : on garde la main sur chaque appel
 * d'outil pour journaliser, valider l'entrée et bloquer toute action d'écriture
 * derrière une validation humaine.
 */
export async function* runClaudeAgent(history: ChatTurn[]): AsyncGenerator<ChatEvent> {
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((t) => ({ role: t.role, content: t.content }));

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      tools,
      messages,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default"
    });

    const queue: ChatEvent[] = [];
    stream.on("text", (delta) => queue.push({ type: "text", delta }));

    let message: Anthropic.Beta.BetaMessage;
    try {
      // On relaie les morceaux de texte au fil de l'eau.
      const done = stream.finalMessage();
      let finished = false;
      done.then(() => (finished = true), () => (finished = true));
      while (!finished || queue.length) {
        while (queue.length) yield queue.shift()!;
        if (!finished) await new Promise((r) => setTimeout(r, 30));
      }
      message = await done;
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) {
        yield { type: "error", message: "Pas d'identifiants Claude : lance `ant auth login` (ou définis ANTHROPIC_API_KEY), ou démarre en mode démo (FRETPILOT_MODE=demo)." };
      } else if (err instanceof Anthropic.RateLimitError) {
        yield { type: "error", message: "Limite de requêtes atteinte, réessaie dans un instant." };
      } else if (err instanceof Anthropic.APIError) {
        yield { type: "error", message: `Erreur API Claude (${err.status ?? "?"}).` };
      } else {
        yield { type: "error", message: "Réponse interrompue, réessaie." };
      }
      return;
    }

    if (message.stop_reason === "refusal") {
      yield { type: "error", message: "Le modèle a refusé de traiter cette demande." };
      return;
    }
    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (message.stop_reason !== "tool_use" || toolUses.length === 0) return;

    messages.push({ role: "assistant", content: message.content });

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const call of toolUses) {
      yield { type: "tool_call", id: call.id, name: call.name, input: call.input };
      const { ok, result } = runTool(call.name, call.input);
      yield { type: "tool_result", id: call.id, name: call.name, ok, result };
      if (ok && call.name === "prepare_email_draft") yield { type: "draft", draft: DRAFTS[DRAFTS.length - 1] };
      results.push({ type: "tool_result", tool_use_id: call.id, content: JSON.stringify(result), is_error: !ok });
    }
    // Tous les résultats dans un seul message utilisateur (appels parallèles).
    messages.push({ role: "user", content: results });
  }
  yield { type: "error", message: "Trop d'étapes pour cette question, reformule-la." };
}
