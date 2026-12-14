// Données de démonstration : transporteur fictif, clients fictifs.
export type ShipmentStatus = "in_transit" | "delivered" | "delayed" | "customs_hold" | "exception";

export interface ShipmentEvent {
  at: string; // ISO
  location: string;
  code: "PICKUP" | "HUB_IN" | "HUB_OUT" | "CUSTOMS" | "OUT_FOR_DELIVERY" | "DELIVERED" | "EXCEPTION";
  note?: string;
}

export interface Shipment {
  id: string;
  client: string;
  clientEmail: string;
  origin: string;
  destination: string;
  carrier: string;
  mode: "road" | "sea" | "air";
  pallets: number;
  freightCost: number; // EUR HT
  pickupAt: string;
  plannedDeliveryAt: string;
  deliveredAt?: string;
  eta?: string;
  status: ShipmentStatus;
  events: ShipmentEvent[];
}

export interface CarrierContract {
  carrier: string;
  slaToleranceHours: number;
  penaltyPerDayPct: number; // % du fret par jour de retard
  penaltyCapPct: number;
  claimDeadlineDays: number;
}

export const CONTRACTS: CarrierContract[] = [
  { carrier: "TransAlpes", slaToleranceHours: 24, penaltyPerDayPct: 5, penaltyCapPct: 15, claimDeadlineDays: 30 },
  { carrier: "NordFret", slaToleranceHours: 12, penaltyPerDayPct: 4, penaltyCapPct: 12, claimDeadlineDays: 21 },
  { carrier: "Iberia Cargo", slaToleranceHours: 24, penaltyPerDayPct: 3, penaltyCapPct: 10, claimDeadlineDays: 30 },
  { carrier: "BlueWave Lines", slaToleranceHours: 72, penaltyPerDayPct: 2, penaltyCapPct: 8, claimDeadlineDays: 45 }
];

// "Aujourd'hui" figé pour que la démo soit reproductible.
export const DEMO_NOW = "2026-12-08T10:00:00Z";

const h = (iso: string, hours: number) => new Date(new Date(iso).getTime() + hours * 3600_000).toISOString();

function make(
  id: string, client: string, origin: string, destination: string, carrier: string, mode: Shipment["mode"],
  pallets: number, freightCost: number, pickupAt: string, transitHours: number, status: ShipmentStatus,
  delayHours = 0, extra: Partial<Shipment> = {}
): Shipment {
  const planned = h(pickupAt, transitHours);
  const events: ShipmentEvent[] = [{ at: pickupAt, location: origin, code: "PICKUP" }];
  const hub = mode === "sea" ? "Port de Marseille-Fos" : mode === "air" ? "CDG Cargo" : "Hub Lyon-Saint-Exupéry";
  events.push({ at: h(pickupAt, Math.round(transitHours * 0.35)), location: hub, code: "HUB_IN" });
  if (status !== "customs_hold") events.push({ at: h(pickupAt, Math.round(transitHours * 0.5) + Math.round(delayHours * 0.6)), location: hub, code: "HUB_OUT" });
  const s: Shipment = {
    id, client, clientEmail: `logistique@${client.toLowerCase().replace(/[^a-z]+/g, "")}.example`, origin, destination, carrier, mode,
    pallets, freightCost, pickupAt, plannedDeliveryAt: planned, status, events, ...extra
  };
  if (status === "delivered") {
    s.deliveredAt = h(planned, delayHours);
    events.push({ at: h(s.deliveredAt, -4), location: destination, code: "OUT_FOR_DELIVERY" });
    events.push({ at: s.deliveredAt, location: destination, code: "DELIVERED" });
  } else if (status === "in_transit") {
    s.eta = planned;
  } else if (status === "delayed") {
    s.eta = h(planned, delayHours);
  } else if (status === "customs_hold") {
    s.eta = h(planned, delayHours);
    events.push({ at: h(pickupAt, Math.round(transitHours * 0.6)), location: `Douane ${destination}`, code: "CUSTOMS", note: extra.events?.[0]?.note ?? "Document manquant : certificat d'origine (EUR.1)" });
    s.events = events;
  } else if (status === "exception") {
    s.eta = h(planned, delayHours);
    events.push({ at: h(pickupAt, Math.round(transitHours * 0.7)), location: hub, code: "EXCEPTION", note: "Palette endommagée au déchargement, photos prises" });
  }
  return s;
}

export const SHIPMENTS: Shipment[] = [
  make("FP-48213", "Maison Verdier", "Lyon", "Milan", "TransAlpes", "road", 12, 1840, "2026-12-01T07:00:00Z", 30, "delivered", 52),
  make("FP-48220", "Atelier Brume", "Lyon", "Milan", "TransAlpes", "road", 6, 960, "2026-12-03T06:00:00Z", 30, "delayed", 38),
  make("FP-48231", "Gourmets du Rhône", "Lyon", "Turin", "TransAlpes", "road", 8, 1120, "2026-12-05T08:00:00Z", 22, "in_transit"),
  make("FP-48244", "Maison Verdier", "Lyon", "Milan", "TransAlpes", "road", 10, 1560, "2026-12-06T07:00:00Z", 30, "in_transit"),
  make("FP-48252", "Cycles Martin", "Paris", "Hambourg", "NordFret", "road", 14, 2310, "2026-12-02T05:00:00Z", 26, "delivered", 4),
  make("FP-48260", "Pharmalis", "Paris", "Rotterdam", "NordFret", "road", 4, 880, "2026-12-04T05:00:00Z", 20, "delayed", 30),
  make("FP-48266", "Cycles Martin", "Paris", "Hambourg", "NordFret", "road", 9, 1490, "2026-12-07T05:00:00Z", 26, "in_transit"),
  make("FP-48271", "Domaine Lescure", "Bordeaux", "Madrid", "Iberia Cargo", "road", 18, 2740, "2026-12-01T06:00:00Z", 28, "delivered", 0),
  make("FP-48279", "Domaine Lescure", "Bordeaux", "Barcelone", "Iberia Cargo", "road", 11, 1650, "2026-12-04T06:00:00Z", 24, "exception", 48),
  make("FP-48283", "Textiles Arno", "Marseille", "Valence", "Iberia Cargo", "road", 7, 1020, "2026-12-06T06:00:00Z", 22, "in_transit"),
  make("FP-48290", "Electro Nova", "Le Havre", "Casablanca", "BlueWave Lines", "sea", 22, 6400, "2026-11-24T09:00:00Z", 240, "customs_hold", 96),
  make("FP-48297", "Pharmalis", "Paris", "Genève", "TransAlpes", "road", 3, 690, "2026-12-05T06:00:00Z", 14, "customs_hold", 36),
  make("FP-48302", "Atelier Brume", "Lyon", "Munich", "NordFret", "road", 5, 940, "2026-12-03T05:00:00Z", 24, "delivered", 18),
  make("FP-48310", "Gourmets du Rhône", "Lyon", "Bruxelles", "NordFret", "road", 9, 1310, "2026-12-06T05:00:00Z", 18, "in_transit"),
  make("FP-48318", "Electro Nova", "Paris", "Londres", "NordFret", "road", 6, 1780, "2026-12-02T04:00:00Z", 30, "delivered", 0),
  make("FP-48325", "Maison Verdier", "Lyon", "Milan", "TransAlpes", "road", 9, 1390, "2026-11-28T07:00:00Z", 30, "delivered", 6),
  make("FP-48333", "Textiles Arno", "Marseille", "Gênes", "TransAlpes", "road", 12, 1720, "2026-12-07T07:00:00Z", 20, "in_transit"),
  make("FP-48340", "Cycles Martin", "Lille", "Anvers", "NordFret", "road", 15, 1180, "2026-12-07T06:00:00Z", 10, "delivered", 0),
  make("FP-48347", "Pharmalis", "Paris", "Montréal", "BlueWave Lines", "air", 2, 3900, "2026-12-06T12:00:00Z", 30, "in_transit"),
  make("FP-48355", "Domaine Lescure", "Bordeaux", "Porto", "Iberia Cargo", "road", 10, 1460, "2026-12-02T06:00:00Z", 26, "delivered", 30)
];

export function findShipment(id: string): Shipment | undefined {
  return SHIPMENTS.find((s) => s.id.toLowerCase() === id.trim().toLowerCase());
}
