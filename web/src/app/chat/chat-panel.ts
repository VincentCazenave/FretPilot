import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { MarkdownPipe } from '../core/markdown.pipe';
import type { ChatMessage, EmailDraft } from '../core/models';

const TOOL_LABELS: Record<string, string> = {
  search_shipments: 'Recherche des expéditions',
  get_shipment: "Lecture du suivi de l'expédition",
  compute_delay_penalty: 'Calcul de la pénalité contractuelle',
  carrier_kpis: 'Indicateurs transporteurs',
  prepare_email_draft: 'Préparation du brouillon de mail',
};

@Component({
  selector: 'fp-chat-panel',
  imports: [FormsModule, MarkdownPipe],
  templateUrl: './chat-panel.html',
  styleUrl: './chat-panel.css',
})
export class ChatPanel {
  private readonly api = inject(ApiService);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  /** Identifiants d'expéditions consultées par l'assistant (surlignées dans le tableau). */
  readonly touched = output<string[]>();

  readonly messages = signal<ChatMessage[]>([]);
  readonly busy = signal(false);
  draft = '';

  readonly suggestions = [
    'Quelles expéditions vers Milan sont en retard ?',
    'Pourquoi la FP-48213 est en retard ? Calcule la pénalité et prépare un mail au client.',
    'Quel transporteur est le moins ponctuel ce mois-ci ?',
  ];

  label(name: string) {
    return TOOL_LABELS[name] ?? name;
  }

  argSummary(input: unknown): string {
    if (!input || typeof input !== 'object') return '';
    return Object.entries(input as Record<string, unknown>)
      .filter(([k]) => k !== 'body')
      .map(([k, v]) => `${k}: ${typeof v === 'string' && v.length > 40 ? v.slice(0, 40) + '…' : v}`)
      .join(' · ');
  }

  async send(text = this.draft) {
    const content = text.trim();
    if (!content || this.busy()) return;
    this.draft = '';
    const history = [...this.messages(), { role: 'user' as const, content, steps: [], drafts: [] }];
    const reply: ChatMessage = { role: 'assistant', content: '', steps: [], drafts: [], streaming: true };
    this.messages.set([...history, reply]);
    this.busy.set(true);
    const ids = new Set<string>();
    try {
      for await (const ev of this.api.chat(history.map(({ role, content }) => ({ role, content })))) {
        if (ev.type === 'text') reply.content += ev.delta;
        else if (ev.type === 'tool_call') reply.steps.push({ id: ev.id, name: ev.name, input: ev.input, done: false });
        else if (ev.type === 'tool_result') {
          const step = reply.steps.find((s) => s.id === ev.id);
          if (step) { step.done = true; step.ok = ev.ok; }
          JSON.stringify(ev.result).match(/FP-\d{5}/g)?.forEach((id) => ids.add(id));
          this.touched.emit([...ids]);
        } else if (ev.type === 'draft') reply.drafts.push(ev.draft);
        else if (ev.type === 'error') reply.error = ev.message;
        this.messages.update((m) => [...m.slice(0, -1), { ...reply }]);
        queueMicrotask(() => this.scrollDown());
      }
    } catch {
      reply.error = "Impossible de joindre l'API.";
    } finally {
      reply.streaming = false;
      this.messages.update((m) => [...m.slice(0, -1), { ...reply }]);
      this.busy.set(false);
    }
  }

  async decide(d: EmailDraft, decision: 'approve' | 'reject') {
    const updated = await this.api.decide(d.id, decision);
    this.messages.update((m) => m.map((msg) => ({ ...msg, drafts: msg.drafts.map((x) => (x.id === d.id ? updated : x)) })));
  }

  private scrollDown() {
    const el = this.scroller()?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
  }
}
