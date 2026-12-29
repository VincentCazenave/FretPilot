import { z } from "zod";
import { CONTRACTS, DEMO_NOW, SHIPMENTS, findShipment, type Shipment } from "../data/shipments.js";

/**
 * Une seule définition des outils métier, partagée par :
 *  - l'assistant du back-office (API Claude, tool use)
 *  - le serveur MCP (Claude Desktop, Claude Code, tout client MCP)
 * Tous les outils sont en lecture seule, sauf la préparation d'un brouillon
 * de mail, qui n'envoie rien : il attend la validation d'un humain.
 */

const hoursBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600_000;

export function delayHours(s: Shipment): number {
  const ref = s.deliveredAt ?? s.eta ?? DEMO_NOW;
  return Math.max(0, Math.round(hoursBetween(s.plannedDeliveryAt, ref)));
}

function summary(s: Shipment) {
  return {
    id: s.id, client: s.client, route: `${s.origin} → ${s.destination}`, carrier: s.carrier, mode: s.mode,
    status: s.status, plannedDeliveryAt: s.plannedDeliveryAt, deliveredAt: s.deliveredAt ?? null, eta: s.eta ?? null,
    delayHours: delayHours(s), late: isLate(s)
  };
}

export interface EmailDraft {
  id: string;
  shipmentId: string;
  to: string;
  subject: string;
  body: string;
  status: "pending_approval" | "approved" | "rejected";
  createdAt: string;
}
export const DRAFTS: EmailDraft[] = [];

export const searchShipmentsSchema = z.object({
  status: z.enum(["in_transit", "delivered", "delayed", "customs_hold", "exception"]).optional()
    .describe("Filtre sur le statut de suivi. Pour savoir ce qui est en retard, utiliser late_only : une expédition livrée, en douane ou en incident peut aussi être en retard"),
  destination: z.string().optional().describe("Ville de destination, ex. Milan"),
  carrier: z.string().optional().describe("Nom du transporteur"),
  client: z.string().optional().describe("Nom du client"),
  late_only: z.boolean().optional().describe("Ne garder que les expéditions en retard par rapport à la date prévue (au-delà de la tolérance du contrat)")
});

export const shipmentIdSchema = z.object({
  shipment_id: z.string().describe("Identifiant de l'expédition, ex. FP-48213")
});

export const carrierKpisSchema = z.object({
  carrier: z.string().optional().describe("Transporteur ; tous si absent")
});

export const emailDraftSchema = z.object({
  shipment_id: z.string().describe("Expédition concernée"),
  subject: z.string().describe("Objet du mail"),
  body: z.string().describe("Corps du mail, en français, prêt à envoyer")
});

function contractOf(carrier: string) {
  return CONTRACTS.find((c) => c.carrier.toLowerCase() === carrier.toLowerCase());
}

/** Seule règle de retard de l'app (écran, assistant, MCP) : au-delà de la tolérance du contrat, livrée ou non. */
export function isLate(s: Shipment): boolean {
  const c = contractOf(s.carrier);
  return delayHours(s) > (c?.slaToleranceHours ?? 0);
}

export const toolHandlers = {
  search_shipments(input: z.infer<typeof searchShipmentsSchema>) {
    const norm = (v: string) => v.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    let rows = SHIPMENTS;
    if (input.status) rows = rows.filter((s) => s.status === input.status);
    if (input.destination) rows = rows.filter((s) => norm(s.destination).includes(norm(input.destination!)));
    if (input.carrier) rows = rows.filter((s) => norm(s.carrier).includes(norm(input.carrier!)));
    if (input.client) rows = rows.filter((s) => norm(s.client).includes(norm(input.client!)));
    if (input.late_only) rows = rows.filter(isLate);
    return { today: DEMO_NOW, count: rows.length, shipments: rows.map(summary) };
  },

  get_shipment(input: z.infer<typeof shipmentIdSchema>) {
    const s = findShipment(input.shipment_id);
    if (!s) return { error: `Expédition ${input.shipment_id} introuvable` };
    return { ...summary(s), pallets: s.pallets, freightCost: s.freightCost, clientEmail: s.clientEmail, events: s.events };
  },

  compute_delay_penalty(input: z.infer<typeof shipmentIdSchema>) {
    const s = findShipment(input.shipment_id);
    if (!s) return { error: `Expédition ${input.shipment_id} introuvable` };
    const c = contractOf(s.carrier);
    if (!c) return { error: `Pas de contrat pour ${s.carrier}` };
    const late = delayHours(s);
    const billable = Math.max(0, late - c.slaToleranceHours);
    const days = Math.ceil(billable / 24);
    const pct = Math.min(days * c.penaltyPerDayPct, c.penaltyCapPct);
    const amount = Math.round((s.freightCost * pct) / 100 * 100) / 100;
    return {
      shipment_id: s.id, carrier: s.carrier, delayHours: late, toleranceHours: c.slaToleranceHours,
      billableDays: days, penaltyPct: pct, capPct: c.penaltyCapPct, freightCost: s.freightCost,
      penaltyAmountEur: amount, claimDeadlineDays: c.claimDeadlineDays,
      clause: `Contrat ${s.carrier} : ${c.penaltyPerDayPct} % du fret par jour entamé au-delà de ${c.slaToleranceHours} h, plafonné à ${c.penaltyCapPct} %.`
    };
  },

  carrier_kpis(input: z.infer<typeof carrierKpisSchema>) {
    const carriers = input.carrier ? CONTRACTS.filter((c) => c.carrier.toLowerCase().includes(input.carrier!.toLowerCase())) : CONTRACTS;
    return carriers.map((c) => {
      const rows = SHIPMENTS.filter((s) => s.carrier === c.carrier);
      const done = rows.filter((s) => s.status === "delivered");
      const onTime = done.filter((s) => !isLate(s)).length;
      return {
        carrier: c.carrier, shipments: rows.length, delivered: done.length,
        onTimeRatePct: done.length ? Math.round((onTime / done.length) * 100) : null,
        openIssues: rows.filter((s) => ["delayed", "customs_hold", "exception"].includes(s.status)).length
      };
    });
  },

  prepare_email_draft(input: z.infer<typeof emailDraftSchema>) {
    const s = findShipment(input.shipment_id);
    if (!s) return { error: `Expédition ${input.shipment_id} introuvable` };
    const draft: EmailDraft = {
      id: `DR-${String(DRAFTS.length + 1).padStart(3, "0")}`, shipmentId: s.id, to: s.clientEmail,
      subject: input.subject, body: input.body, status: "pending_approval", createdAt: new Date().toISOString()
    };
    DRAFTS.push(draft);
    return { draft_id: draft.id, to: draft.to, status: draft.status, note: "Brouillon enregistré. Rien n'est envoyé tant qu'un opérateur ne l'a pas validé." };
  }
} as const;

export type ToolName = keyof typeof toolHandlers;

export const TOOL_DEFS: { name: ToolName; description: string; schema: z.ZodObject<any> }[] = [
  { name: "search_shipments", schema: searchShipmentsSchema,
    description: "Cherche des expéditions par statut, destination, transporteur ou client. Renvoie le retard en heures par rapport à la date prévue." },
  { name: "get_shipment", schema: shipmentIdSchema,
    description: "Détail d'une expédition : client, coût du fret, e-mail du client et historique complet des événements de suivi." },
  { name: "compute_delay_penalty", schema: shipmentIdSchema,
    description: "Calcule la pénalité de retard due par le transporteur selon son contrat (tolérance, % par jour, plafond)." },
  { name: "carrier_kpis", schema: carrierKpisSchema,
    description: "Indicateurs par transporteur : taux de livraison à l'heure, volume, incidents ouverts." },
  { name: "prepare_email_draft", schema: emailDraftSchema,
    description: "Enregistre un brouillon de mail au client d'une expédition. N'envoie rien : un opérateur doit le valider dans l'interface." }
];

export function runTool(name: string, rawInput: unknown): { ok: boolean; result: unknown } {
  const def = TOOL_DEFS.find((t) => t.name === name);
  if (!def) return { ok: false, result: { error: `Outil inconnu : ${name}` } };
  const parsed = def.schema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, result: { error: "Entrée invalide", details: parsed.error.issues } };
  const handler = toolHandlers[def.name] as (i: unknown) => unknown;
  return { ok: true, result: handler(parsed.data) };
}
