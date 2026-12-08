import { Component, effect, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, SlicePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { EvidenceService } from '../evidence.service';
import { EVIDENCE_TYPE_ICONS, EVIDENCE_TYPE_LABELS, Evidence } from '../evidence';
import { MatDialog } from '@angular/material/dialog';
import { EvidenceFormDialog } from '../evidence-form-dialog/evidence-form-dialog';
@Component({
  selector: 'app-requirement-evidence',
  imports: [DatePipe, SlicePipe, MatButtonModule, MatIconModule, MatTooltipModule, MatProgressBarModule],
  templateUrl: './requirement-evidence.html',
  styleUrl: './requirement-evidence.scss',
})
export class RequirementEvidence {
  private readonly evidenceService = inject(EvidenceService);
  private readonly dialog = inject(MatDialog);
  readonly requirementId = input.required<string>();

  protected readonly typeLabels = EVIDENCE_TYPE_LABELS;
  protected readonly typeIcons = EVIDENCE_TYPE_ICONS;

  protected readonly evidence = signal<Evidence[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => this.load(this.requirementId()));
  }

  protected load(requirementId: string): void {
    this.loading.set(true);
    this.error.set(null);

    this.evidenceService.getAll({ requirementId }).subscribe({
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

    protected openDialog(evidence?: Evidence): void {
    this.dialog
      .open(EvidenceFormDialog, {
        data: { requirementId: this.requirementId(), evidence },
        width: '560px',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.load(this.requirementId());
      });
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