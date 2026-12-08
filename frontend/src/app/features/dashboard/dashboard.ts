import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { CATEGORIES } from '../catalog-page/requirement';
import {
  DashboardService,
  STATUS_ICONS,
  STATUS_LABELS,
  Status,
  statusText,
} from './dashboard.service';

// Koliko stavki prikazati u popisu "Najhitnije"
const URGENT_LIMIT = 6;

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly dashboard = inject(DashboardService);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statusIcons = STATUS_ICONS;
  protected readonly statusText = statusText;
  protected readonly statuses: Status[] = ['red', 'amber', 'green'];

  protected readonly summary = computed(() => this.dashboard.data()?.summary ?? null);

  // Pokrivenost po kategoriji: koliko zahtjeva ima valjan dokaz (zeleno ili narančasto)
  protected readonly byCategory = computed(() => {
    const controls = this.dashboard.data()?.controls ?? [];

    return CATEGORIES.map((category) => {
      const items = controls.filter((c) => (c.theme ?? 'clause') === category.key);
      const count = (status: Status) => items.filter((c) => c.status === status).length;
      const total = items.length;
      const green = count('green');
      const amber = count('amber');
      const covered = green + amber;

      return {
        ...category,
        total,
        covered,
        percent: total ? Math.round((covered / total) * 100) : 0,
        green: total ? (green / total) * 100 : 0,
        amber: total ? (amber / total) * 100 : 0,
      };
    });
  });

  // Najprije dokazi koji su istekli ili uskoro ističu (po broju dana), zatim zahtjevi bez dokaza
  protected readonly urgent = computed(() => {
    const controls = this.dashboard.data()?.controls ?? [];
    const dated = controls
      .filter((c) => c.status !== 'green' && c.daysLeft !== null)
      .sort((a, b) => a.daysLeft! - b.daysLeft!);
    const missing = controls.filter((c) => c.reason === 'missing');

    return [...dated, ...missing].slice(0, URGENT_LIMIT);
  });

  constructor() {
    this.dashboard.load();
  }

  protected percent(count: number): number {
    const total = this.summary()?.total ?? 0;
    return total ? (count / total) * 100 : 0;
  }
}
