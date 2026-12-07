import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { CatalogService } from './catalog.service';
import { CATEGORIES, Requirement, categoryOf } from './requirement';

@Component({
  imports: [
    MatTableModule,
    MatProgressBarModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatRippleModule,
  ],
  selector: 'app-catalog-page',
  styleUrl: './catalog-page.scss',
  templateUrl: './catalog-page.html',
})
export class CatalogPage implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly router = inject(Router);

  protected readonly categories = CATEGORIES;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  private readonly requirements = signal<Requirement[]>([]);

  protected readonly category = this.catalogService.selectedCategory;
  protected readonly search = this.catalogService.searchTerm;

  private readonly matching = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) return this.requirements();

    return this.requirements().filter((r) =>
      [r.id, r.title, r.summary ?? ''].some((text) => text.toLowerCase().includes(term)),
    );
  });

  protected readonly counts = computed(() => {
    const counts: Record<string, number> = {};
    for (const r of this.matching()) {
      const key = categoryOf(r);
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  });

  protected readonly rows = computed(() =>
    this.matching().filter((r) => categoryOf(r) === this.category()),
  );
  protected readonly columns = ['id', 'title', 'cadence'];

  ngOnInit(): void {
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
