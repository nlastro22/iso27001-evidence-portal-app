import { Component, OnInit, inject, signal } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatIconModule } from '@angular/material/icon';
import { CatalogService } from './catalog.service';
import { Requirement, THEME_LABELS, TYPE_LABELS } from './requirement';

@Component({
  imports: [MatTableModule, MatProgressBarModule, MatIconModule],
  selector: 'app-catalog-page',
  styleUrl: './catalog-page.scss',
  templateUrl: './catalog-page.html',
})
export class CatalogPage implements OnInit {
  private readonly catalogService = inject(CatalogService);

  protected readonly requirements = signal<Requirement[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly columns = ['id', 'title', 'theme', 'cadence'];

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

  protected themeLabel(r: Requirement): string {
    return r.theme ? THEME_LABELS[r.theme] : TYPE_LABELS[r.type];
  }
}
