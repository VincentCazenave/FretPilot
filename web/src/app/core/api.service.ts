import { Injectable } from '@angular/core';
import type { ChatEvent, EmailDraft, Shipment } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  async config(): Promise<{ mode: 'live' | 'demo' }> {
    return (await fetch('/api/config')).json();
  }

  async shipments(): Promise<Shipment[]> {
    return (await fetch('/api/shipments')).json();
  }

  async decide(draftId: string, decision: 'approve' | 'reject'): Promise<EmailDraft> {
    const res = await fetch(`/api/drafts/${draftId}/${decision}`, { method: 'POST' });
    return (await res.json()).draft;
  }

  /** Lit le flux SSE de /api/chat et renvoie chaque événement dès qu'il arrive. */
  async *chat(messages: { role: string; content: string }[], signal?: AbortSignal): AsyncGenerator<ChatEvent> {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      signal,
    });
    if (!res.body) throw new Error('Pas de flux');
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let sep: number;
      while ((sep = buffer.indexOf('\n\n')) >= 0) {
        const raw = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        const line = raw.split('\n').find((l) => l.startsWith('data: '));
        if (line) yield JSON.parse(line.slice(6)) as ChatEvent;
      }
    }
  }
}
