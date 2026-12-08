import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import {
  DashboardControl,
  DashboardService,
  STATUS_ICONS,
  STATUS_LABELS,
  Status,
  statusText,
} from '../dashboard/dashboard.service';
import { CatalogService, StatusFilter } from './catalog.service';
import { CATEGORIES, Category, Requirement, categoryOf } from './requirement';

@Component({
  imports: [
    MatTableModule,
    MatProgressBarModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatRippleModule,
  ],
  selector: 'app-catalog-page',
  styleUrl: './catalog-page.scss',
  templateUrl: './catalog-page.html',
})
export class CatalogPage implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly dashboard = inject(DashboardService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly categories = CATEGORIES;
  protected readonly statuses: Status[] = ['red', 'amber', 'green'];
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statusIcons = STATUS_ICONS;
  protected readonly statusText = statusText;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  private readonly requirements = signal<Requirement[]>([]);

  protected readonly category = this.catalogService.selectedCategory;
  protected readonly search = this.catalogService.searchTerm;
  protected readonly status = this.catalogService.statusFilter;

  private readonly statusById = computed(() => {
    const map = new Map<string, DashboardControl>();
    for (const c of this.dashboard.data()?.controls ?? []) {
      map.set(c.id, c);
    }
    return map;
  });

  private readonly matching = computed(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.status();

    return this.requirements().filter((r) => {
      const matchesSearch =
        !term || [r.id, r.title, r.summary ?? ''].some((t) => t.toLowerCase().includes(term));
      const matchesStatus = status === 'all' || this.statusOf(r)?.status === status;
      return matchesSearch && matchesStatus;
    });
  });

  protected readonly counts = computed(() => {
    const counts: Partial<Record<Category, number>> = {};
    for (const r of this.matching()) {
      const key = categoryOf(r);
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  });

  protected readonly rows = computed(() =>
    this.matching().filter((r) => categoryOf(r) === this.category()),
  );
  protected readonly columns = ['id', 'title', 'cadence', 'status'];

  private pickCategory = false;

  constructor() {
    effect(() => {
      const counts = this.counts();
      if (!this.pickCategory || this.loading() || !this.dashboard.data()) return;

      this.pickCategory = false;
      if (!counts[this.category()]) {
        const first = CATEGORIES.find((c) => counts[c.key]);
        if (first) this.category.set(first.key);
      }
    });
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const status = params.get('status') as StatusFilter | null;
    const category = params.get('kategorija') as Category | null;

    if (status && ['all', ...this.statuses].includes(status)) {
      this.status.set(status);
      this.search.set('');
      this.pickCategory = !category;
    }
    if (category && CATEGORIES.some((c) => c.key === category)) {
      this.category.set(category);
      if (!status) this.status.set('all');
    }

    this.catalogService.getRequirements().subscribe({
      next: (data) => {
        this.requirements.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Katalog nije moguće učitati. Je li backend pokrenut?');
        this.loading.set(false);
      },
    });
  }

  protected statusOf(r: Requirement): DashboardControl | undefined {
    return this.statusById().get(r.id);
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected open(r: Requirement): void {
    if (!this.isGroup(r)) {
      this.router.navigate(['/katalog', r.id]);
    }
  }

  protected isGroup(r: Requirement): boolean {
    return r.type === 'clause' && !r.parentId;
  }
}
