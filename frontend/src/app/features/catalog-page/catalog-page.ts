import { Component, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatRippleModule } from '@angular/material/core';
import { CatalogService } from './catalog.service';
import { CATEGORIES, Category, Requirement, categoryOf } from './requirement';

@Component({
  imports: [
    MatTableModule,
    MatPaginatorModule,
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

  protected readonly categories = CATEGORIES;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  private readonly requirements = signal<Requirement[]>([]);

  protected readonly category = signal<Category>('clause');
  protected readonly search = signal('');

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

  protected readonly dataSource = new MatTableDataSource<Requirement>([]);
  protected readonly columns = ['id', 'title', 'cadence'];

  private readonly paginator = viewChild(MatPaginator);

  constructor() {
    effect(() => {
      const paginator = this.paginator();
      if (paginator) {
        this.dataSource.paginator = paginator;
      }
    });

    effect(() => {
      const category = this.category();
      this.dataSource.data = this.matching().filter((r) => categoryOf(r) === category);
      this.paginator()?.firstPage();
    });
  }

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

  protected isGroup(r: Requirement): boolean {
    return r.type === 'clause' && !r.parentId;
  }
}
