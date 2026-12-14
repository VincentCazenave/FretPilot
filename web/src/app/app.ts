import { Component, inject, OnInit, signal } from '@angular/core';
import { ApiService } from './core/api.service';
import type { Shipment } from './core/models';
import { ShipmentsPanel } from './shipments/shipments-panel';
import { ChatPanel } from './chat/chat-panel';

@Component({
  selector: 'app-root',
  imports: [ShipmentsPanel, ChatPanel],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly api = inject(ApiService);
  readonly shipments = signal<Shipment[]>([]);
  readonly highlighted = signal<Set<string>>(new Set());
  readonly mode = signal<'live' | 'demo' | null>(null);

  async ngOnInit() {
    const [shipments, cfg] = await Promise.all([this.api.shipments(), this.api.config()]);
    this.shipments.set(shipments);
    this.mode.set(cfg.mode);
  }

  onTouched(ids: string[]) {
    this.highlighted.set(new Set(ids));
  }
}
