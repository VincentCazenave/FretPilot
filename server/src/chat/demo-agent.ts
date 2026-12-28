import { DRAFTS, runTool } from "../tools/logistics-tools.js";
import type { ChatEvent, ChatTurn } from "./events.js";

/**
 * Mode démo hors ligne : utile sans clé API (salon, entretien, captures).
 * Les appels d'outils et leurs résultats sont réels ; seul le choix des outils
 * et la rédaction de la réponse sont scriptés pour 3 questions types.
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

async function* call(name: string, input: unknown): AsyncGenerator<ChatEvent, any> {
  const id = `demo_${Math.random().toString(36).slice(2, 8)}`;
  yield { type: "tool_call", id, name, input };
  await sleep(350);
  const { ok, result } = runTool(name, input);
  yield { type: "tool_result", id, name, ok, result };
  if (ok && name === "prepare_email_draft") yield { type: "draft", draft: DRAFTS[DRAFTS.length - 1] };
  return result;
}

async function* say(text: string): AsyncGenerator<ChatEvent> {
  for (const chunk of text.match(/.{1,12}/gs) ?? []) {
    yield { type: "text", delta: chunk };
    await sleep(18);
  }
}

export async function* runDemoAgent(history: ChatTurn[]): AsyncGenerator<ChatEvent> {
  const q = history[history.length - 1]?.content.toLowerCase() ?? "";
  const id = q.match(/fp-\d{5}/i)?.[0]?.toUpperCase();

  if (id && /(mail|pénalit|penalit|réclam|reclam|bloqu|pourquoi)/.test(q)) {
    const s = yield* call("get_shipment", { shipment_id: id });
    if (s.error) { yield* say(s.error); return; }
    const p = yield* call("compute_delay_penalty", { shipment_id: id });
    const delivered = s.status === "delivered";
    if (!s.late) {
      const state = delivered ? `a été livrée le ${fmt(s.deliveredAt)}` : `est en cours, livraison prévue le ${fmt(s.plannedDeliveryAt)}`;
      yield* say(`**${s.id}** (${s.client}, ${s.route}) ${state}. Elle n'est pas en retard au sens du contrat (tolérance de ${p.toleranceHours} h) : pas de pénalité, et je n'ai pas préparé de mail.`);
      return;
    }
    const facts = delivered
      ? `a été livrée le ${fmt(s.deliveredAt)}, soit ${s.delayHours} h après la date prévue`
      : `n'est pas encore livrée. Elle était prévue le ${fmt(s.plannedDeliveryAt)} et son retard est estimé à ${s.delayHours} h`;
    const next = delivered
      ? `Nous avons ouvert une réclamation auprès du transporteur ${s.carrier}. Nous revenons vers vous sous 5 jours ouvrés avec la compensation applicable.`
      : `Nous suivons votre expédition avec le transporteur ${s.carrier} et nous vous confirmerons la date de livraison dès que possible.`;
    const body = `Bonjour,\n\nVotre expédition ${s.id} (${s.route}) ${facts}. Nous vous présentons nos excuses.\n\n${next}\n\nCordialement,\nService client FretPilot`;
    const d = yield* call("prepare_email_draft", { shipment_id: id, subject: `Retard de livraison – expédition ${s.id}`, body });
    const issue = s.events.find((e: any) => e.note);
    const hubOut = s.events.find((e: any) => e.code === "HUB_OUT");
    const cause = issue ? issue.note : hubOut ? `sortie du hub retardée au ${fmt(hubOut.at)}` : "non renseignée";
    yield* say(
      `**${s.id}** (${s.client}, ${s.route}) ${delivered ? "a été livrée avec" : "n'est pas encore livrée et a"} **${s.delayHours} h de retard**${delivered ? "" : " estimé"}.\n\n` +
      `- Cause visible dans le suivi : ${cause}.\n` +
      `- ${p.clause}\n` +
      `- Pénalité ${delivered ? "due" : "estimée à ce stade, due"} par ${p.carrier} : **${eur(p.penaltyAmountEur)}** (${p.penaltyPct} % de ${eur(p.freightCost)}), réclamation à faire sous ${p.claimDeadlineDays} jours.\n\n` +
      `J'ai préparé le mail au client (brouillon **${d.draft_id}**, à ${d.to}). Il n'est pas envoyé : vérifie-le et valide-le ci-dessous.`
    );
    return;
  }

  if (/(retard|en retard|late)/.test(q)) {
    const dest = q.match(/(milan|turin|hambourg|rotterdam|madrid|barcelone|genève|geneve|munich|bruxelles|londres|casablanca)/)?.[0];
    const r = yield* call("search_shipments", { late_only: true, ...(dest ? { destination: dest } : {}) });
    const lines = r.shipments.map((s: any) => `- **${s.id}** · ${s.client} · ${s.carrier} · ${s.status === "delivered" ? "livrée" : "en cours"} · **+${s.delayHours} h**`).join("\n");
    yield* say(
      r.count === 0 ? "Aucune expédition en retard sur ce périmètre." :
      `**${r.count} expédition${r.count > 1 ? "s" : ""} en retard**${dest ? ` vers ${dest[0].toUpperCase() + dest.slice(1)}` : ""} (au-delà de la tolérance du contrat) :\n\n${lines}\n\n` +
      (new Set(r.shipments.map((s: any) => s.carrier)).size === 1 && r.count > 1
        ? `Elles passent toutes par **${r.shipments[0].carrier}** : ça vaut le coup d'en parler avec lui. `
        : "") + "Tu veux que je calcule les pénalités ou que je prépare un mail client ?"
    );
    return;
  }

  if (/(transporteur|carrier|kpi|ponctualit|à l'heure)/.test(q)) {
    const k = yield* call("carrier_kpis", {});
    const lines = k.map((c: any) => `- **${c.carrier}** : ${c.onTimeRatePct ?? "–"} % à l'heure sur ${c.delivered} livraisons, ${c.openIssues} incident${c.openIssues > 1 ? "s" : ""} ouvert${c.openIssues > 1 ? "s" : ""}`).join("\n");
    yield* say(`Ponctualité des transporteurs ce mois-ci :\n\n${lines}\n\nLe moins fiable est celui avec le taux le plus bas : je peux lister ses expéditions en cours si tu veux anticiper.`);
    return;
  }

  yield* say("En mode démo, je réponds à trois questions types : les expéditions en retard vers une ville, le détail et la pénalité d'une expédition (avec mail client), et la ponctualité des transporteurs. Avec une clé API, je réponds à tout.");
}
