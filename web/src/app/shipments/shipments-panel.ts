import { Component, computed, input, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import type { Shipment, ShipmentStatus } from '../core/models';

const LABELS: Record<ShipmentStatus, string> = {
  in_transit: 'En transit',
  delivered: 'Livrée',
  delayed: 'Retard annoncé',
  customs_hold: 'Bloquée douane',
  exception: 'Incident',
};

type Filter = ShipmentStatus | 'late' | 'all' | 'issues';

@Component({
  selector: 'fp-shipments-panel',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './shipments-panel.html',
  styleUrl: './shipments-panel.css',
})
export class ShipmentsPanel {
  readonly shipments = input.required<Shipment[]>();
  readonly highlighted = input<Set<string>>(new Set());
  readonly filter = signal<Filter>('all');
  readonly labels = LABELS;

  readonly kpis = computed(() => {
    const s = this.shipments();
    return [
      { key: 'in_transit' as const, label: 'En transit', value: s.filter((x) => x.status === 'in_transit').length, tone: 'blue' },
      { key: 'late' as const, label: 'En retard', value: s.filter((x) => x.late).length, tone: 'amber' },
      { key: 'customs_hold' as const, label: 'Bloquées en douane', value: s.filter((x) => x.status === 'customs_hold').length, tone: 'violet' },
      { key: 'exception' as const, label: 'Incidents', value: s.filter((x) => x.status === 'exception').length, tone: 'red' },
    ];
  });

  readonly rows = computed(() => {
    const f = this.filter();
    const s = this.shipments();
    if (f === 'all') return s;
    if (f === 'late') return s.filter((x) => x.late);
    if (f === 'issues') return s.filter((x) => ['delayed', 'customs_hold', 'exception'].includes(x.status));
    return s.filter((x) => x.status === f);
  });

  toggle(key: Filter) {
    this.filter.update((f) => (f === key ? 'all' : key));
  }
}
