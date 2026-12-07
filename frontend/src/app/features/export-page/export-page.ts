import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDividerModule } from '@angular/material/divider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ExportRequirement, ExportService } from './export.service';

type GroupFilter = 'all' | 'clause' | 'organizational' | 'people' | 'physical' | 'technological';

const GROUP_LABELS: Record<Exclude<GroupFilter, 'all'>, string> = {
  clause: 'Klauzule 4–10',
  organizational: 'Organizacijske (A.5)',
  people: 'Ljudi (A.6)',
  physical: 'Fizičke (A.7)',
  technological: 'Tehnološke (A.8)',
};

@Component({
  selector: 'app-export-page',
  imports: [
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatProgressSpinnerModule,
    MatDividerModule,
    MatTooltipModule,
  ],
  templateUrl: './export-page.html',
  styleUrl: './export-page.scss',
})
export class ExportPage implements OnInit {
  private readonly exportService = inject(ExportService);

  protected readonly groupLabels = GROUP_LABELS;
  protected readonly groups = Object.keys(GROUP_LABELS) as Exclude<GroupFilter, 'all'>[];

  protected readonly requirements = signal<ExportRequirement[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly search = signal('');
  protected readonly group = signal<GroupFilter>('all');
  protected readonly onlyWithEvidence = signal(true);

  protected readonly selected = signal<ReadonlySet<string>>(new Set());

  protected readonly exporting = signal(false);
  protected readonly exportError = signal<string | null>(null);
  protected readonly lastExport = signal<string | null>(null);

  protected readonly visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    const group = this.group();
    const onlyWithEvidence = this.onlyWithEvidence();

    return this.requirements().filter((r) => {
      if (onlyWithEvidence && r.evidenceCount === 0) return false;
      if (group === 'clause' && r.type !== 'clause') return false;
      if (group !== 'all' && group !== 'clause' && r.theme !== group) return false;
      if (term && !`${r.id} ${r.title}`.toLowerCase().includes(term)) return false;
      return true;
    });
  });

  protected readonly selectedItems = computed(() =>
    this.requirements().filter((r) => this.selected().has(r.id)),
  );

  protected readonly summary = computed(() => {
    const items = this.selectedItems();
    return {
      count: items.length,
      controls: items.filter((r) => r.type === 'control').length,
      clauses: items.filter((r) => r.type === 'clause').length,
      evidenceLinks: items.reduce((sum, r) => sum + r.evidenceCount, 0),
      withoutEvidence: items.filter((r) => r.evidenceCount === 0).length,
      withExpired: items.filter((r) => r.expiredCount > 0).length,
    };
  });

  protected readonly controlsWithEvidence = computed(
    () => this.requirements().filter((r) => r.type === 'control' && r.evidenceCount > 0).length,
  );

  protected readonly allVisibleSelected = computed(() => {
    const visible = this.visible();
    return visible.length > 0 && visible.every((r) => this.selected().has(r.id));
  });

  protected readonly someVisibleSelected = computed(
    () => !this.allVisibleSelected() && this.visible().some((r) => this.selected().has(r.id)),
  );

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.exportService.getRequirements().subscribe({
      next: (rows) => {
        this.requirements.set(rows);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loadError.set(
          err.status === 0
            ? 'Server nije dostupan. Je li backend pokrenut?'
            : (err.error?.message ?? 'Popis kontrola nije učitan.'),
        );
        this.loading.set(false);
      },
    });
  }

  protected toggle(id: string): void {
    const next = new Set(this.selected());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selected.set(next);
  }

  protected toggleAllVisible(): void {
    const next = new Set(this.selected());
    const visible = this.visible();
    if (this.allVisibleSelected()) visible.forEach((r) => next.delete(r.id));
    else visible.forEach((r) => next.add(r.id));
    this.selected.set(next);
  }

  protected selectAllWithEvidence(): void {
    this.selected.set(
      new Set(this.requirements().filter((r) => r.evidenceCount > 0).map((r) => r.id)),
    );
  }

  protected clearSelection(): void {
    this.selected.set(new Set());
  }

  protected groupOf(r: ExportRequirement): string {
    return r.type === 'clause' ? GROUP_LABELS.clause : r.theme ? GROUP_LABELS[r.theme] : '';
  }

  protected exportZip(): void {
    const ids = this.selectedItems().map((r) => r.id);
    if (ids.length === 0 || this.exporting()) return;

    this.exporting.set(true);
    this.exportError.set(null);
    this.lastExport.set(null);

    this.exportService.downloadZip(ids).subscribe({
      next: (response) => {
        const fileName = this.fileNameFrom(response.headers.get('Content-Disposition'));
        this.saveBlob(response.body!, fileName);
        this.lastExport.set(fileName);
        this.exporting.set(false);
      },
      error: async (err: HttpErrorResponse) => {
        this.exportError.set(await this.errorMessage(err));
        this.exporting.set(false);
      },
    });
  }

  private fileNameFrom(header: string | null): string {
    const match = header?.match(/filename="?([^"]+)"?/);
    return match?.[1] ?? 'iso27001-export.zip';
  }

  private saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Kod responseType 'blob' i poruka o grešci dolazi kao Blob, pa je treba pročitati.
  private async errorMessage(err: HttpErrorResponse): Promise<string> {
    if (err.status === 0) return 'Server nije dostupan. Je li backend pokrenut?';
    try {
      const body = err.error instanceof Blob ? JSON.parse(await err.error.text()) : err.error;
      return body?.message ?? 'Export nije uspio.';
    } catch {
      return 'Export nije uspio.';
    }
  }
}
