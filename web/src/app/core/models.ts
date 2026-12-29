export type ShipmentStatus = 'in_transit' | 'delivered' | 'delayed' | 'customs_hold' | 'exception';

export interface Shipment {
  id: string;
  client: string;
  origin: string;
  destination: string;
  carrier: string;
  mode: 'road' | 'sea' | 'air';
  pallets: number;
  freightCost: number;
  plannedDeliveryAt: string;
  deliveredAt?: string;
  eta?: string;
  status: ShipmentStatus;
  delayHours: number;
  /** Au-delà de la tolérance du contrat, calculé par l'API. */
  late: boolean;
}

export interface EmailDraft {
  id: string;
  shipmentId: string;
  to: string;
  subject: string;
  body: string;
  status: 'pending_approval' | 'approved' | 'rejected';
}

export type ChatEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; id: string; name: string; ok: boolean; result: unknown }
  | { type: 'draft'; draft: EmailDraft }
  | { type: 'error'; message: string }
  | { type: 'done'; mode: 'live' | 'demo' };

export interface ToolStep {
  id: string;
  name: string;
  input: unknown;
  ok?: boolean;
  done: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  steps: ToolStep[];
  drafts: EmailDraft[];
  error?: string;
  streaming?: boolean;
}
