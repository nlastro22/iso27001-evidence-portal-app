import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CATEGORIES, Category } from '../catalog-page/requirement';
import {
  DashboardControl,
  DashboardService,
  STATUS_ICONS,
  STATUS_LABELS,
  Status,
} from './dashboard.service';

type StatusFilter = Status | 'all';

const STATUS_ORDER: Record<Status, number> = { red: 0, amber: 1, green: 2 };

const GENERIC_SUGGESTIONS = [
  'Odobrena politika ili postupak koji pokriva ovaj zahtjev',
  'Zapis o provedbi (izvještaj, screenshot ili konfiguracija) s datumom',
  'Atestacija vlasnika s datumom zadnjeg i sljedećeg pregleda',
];

@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatTooltipModule,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly dashboard = inject(DashboardService);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statusIcons = STATUS_ICONS;
  protected readonly categories = CATEGORIES;
  protected readonly statuses: Status[] = ['red', 'amber', 'green'];

  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly categoryFilter = signal<Category | ''>('');
  protected readonly search = signal('');
  protected readonly expanded = signal<string | null>(null);

  protected readonly summary = computed(() => this.dashboard.data()?.summary ?? null);

  protected readonly rows = computed(() => {
    const status = this.statusFilter();
    const category = this.categoryFilter();
    const term = this.search().trim().toLowerCase();

    return (this.dashboard.data()?.controls ?? [])
      .filter((c) => status === 'all' || c.status === status)
      .filter((c) => !category || (c.theme ?? 'clause') === category)
      .filter((c) => !term || `${c.id} ${c.title}`.toLowerCase().includes(term))
      .sort(
        (a, b) =>
          STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
          (a.daysLeft ?? -Infinity) - (b.daysLeft ?? -Infinity),
      );
  });

  constructor() {
    this.dashboard.load();
  }

  protected percent(count: number): number {
    const total = this.summary()?.total ?? 0;
    return total ? (count / total) * 100 : 0;
  }

  protected toggle(id: string): void {
    this.expanded.update((current) => (current === id ? null : id));
  }

  protected suggestionsFor(control: DashboardControl): string[] {
    return control.suggestions.length ? control.suggestions : GENERIC_SUGGESTIONS;
  }

  protected detail(control: DashboardControl): string {
    switch (control.reason) {
      case 'missing':
        return 'Nema dokaza';
      case 'expired':
        return `Isteklo prije ${Math.abs(control.daysLeft!)} d`;
      case 'expiring':
        return control.daysLeft === 0 ? 'Ističe danas' : `Ističe za ${control.daysLeft} d`;
      default:
        return `Vrijedi još ${control.daysLeft} d`;
    }
  }

  protected clearFilters(): void {
    this.statusFilter.set('all');
    this.categoryFilter.set('');
    this.search.set('');
  }
}