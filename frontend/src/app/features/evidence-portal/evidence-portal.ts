import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, SlicePipe } from '@angular/common';
import { debounceTime } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EvidenceService } from './evidence.service';
import { EVIDENCE_TYPE_LABELS, Evidence, EvidenceType } from './evidence';

@Component({
  selector: 'app-evidence-portal',
  imports: [
    ReactiveFormsModule,
    DatePipe,
    SlicePipe,
    MatTableModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './evidence-portal.html',
  styleUrl: './evidence-portal.scss',
})
export class EvidencePortal {
  private readonly evidenceService = inject(EvidenceService);

  protected readonly types = Object.keys(EVIDENCE_TYPE_LABELS) as EvidenceType[];

  private readonly typeIcons: Record<EvidenceType, string> = {
    document: 'description',
    screenshot: 'image',
    config: 'code',
    link: 'link',
    attestation: 'verified',
  };

  protected readonly columns = ['type', 'title', 'requirements', 'details', 'date', 'actions'];

  protected readonly filters = inject(FormBuilder).nonNullable.group({
    search: '',
    type: '' as EvidenceType | '',
    requirementId: '',
  });

  protected readonly evidence = signal<Evidence[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();

    this.filters.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.evidenceService.getAll(this.filters.getRawValue()).subscribe({
      next: (items) => {
        this.evidence.set(items);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(this.errorMessage(err, 'Dokazi se nisu mogli učitati.'));
        this.loading.set(false);
      },
    });
  }

  protected typeLabel(type: EvidenceType): string {
    return EVIDENCE_TYPE_LABELS[type];
  }

  protected typeIcon(type: EvidenceType): string {
    return this.typeIcons[type];
  }

  protected clearFilters(): void {
    this.filters.reset();
  }

  protected fileUrl(item: Evidence): string {
    return this.evidenceService.fileUrl(item.id);
  }

  protected remove(item: Evidence): void {
    if (!confirm(`Obrisati dokaz "${item.title}"? Ovo se ne može poništiti.`)) {
      return;
    }

    this.evidenceService.delete(item.id).subscribe({
      next: () => this.evidence.update((list) => list.filter((e) => e.id !== item.id)),
      error: (err: HttpErrorResponse) =>
        this.error.set(this.errorMessage(err, 'Dokaz nije obrisan.')),
    });
  }

  private errorMessage(err: HttpErrorResponse, fallback: string): string {
    return err.status === 0
      ? 'Server nije dostupan. Je li backend pokrenut?'
      : (err.error?.message ?? fallback);
  }
}