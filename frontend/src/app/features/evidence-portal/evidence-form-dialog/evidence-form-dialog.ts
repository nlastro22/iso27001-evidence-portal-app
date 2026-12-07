import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EvidenceService } from '../evidence.service';
import { EVIDENCE_TYPE_LABELS, Evidence, EvidenceFormValue, EvidenceType } from '../evidence';
export interface EvidenceFormDialogData {
  requirementId: string;
  evidence?: Evidence;
}
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB, isto kao na backendu

const FILE_ACCEPT: Partial<Record<EvidenceType, string>> = {
  document: '.pdf,.doc,.docx,.xls,.xlsx,.txt',
  screenshot: 'image/*',
};

@Component({
  selector: 'app-evidence-form-dialog',
  imports: [
    ReactiveFormsModule,
    DecimalPipe,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './evidence-form-dialog.html',
  styleUrl: './evidence-form-dialog.scss',
})
export class EvidenceFormDialog {
  private readonly evidenceService = inject(EvidenceService);
  private readonly dialogRef = inject(MatDialogRef<EvidenceFormDialog>);
  protected readonly data = inject<EvidenceFormDialogData>(MAT_DIALOG_DATA);
  protected readonly existing = this.data.evidence ?? null;
  protected readonly isEdit = this.existing !== null;
  protected readonly typeLabels = EVIDENCE_TYPE_LABELS;
  protected readonly types = Object.keys(EVIDENCE_TYPE_LABELS) as EvidenceType[];

    protected readonly form = inject(FormBuilder).nonNullable.group({
    type: [{ value: this.existing?.type ?? ('document' as EvidenceType), disabled: this.isEdit }],
    title: [this.existing?.title ?? '', Validators.required],
    description: this.existing?.description ?? '',
    url: this.existing?.url ?? '',
    configText: this.existing?.configText ?? '',
    owner: this.existing?.owner ?? '',
    lastReviewedAt: this.existing?.lastReviewedAt ?? '',
    nextReviewAt: this.existing?.nextReviewAt ?? '',
  });
  protected readonly type = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  protected readonly hasFile = computed(() => this.type() in FILE_ACCEPT);
  protected readonly accept = computed(() => FILE_ACCEPT[this.type()] ?? '');

  protected readonly file = signal<File | null>(null);
  protected readonly fileError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.updateValidators(this.form.controls.type.value);

    this.form.controls.type.valueChanges.pipe(takeUntilDestroyed()).subscribe((type) => {
      this.updateValidators(type);
      this.file.set(null);
      this.fileError.set(null);
    });
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = input.files?.[0] ?? null;
    input.value = '';

    this.fileError.set(null);

    if (selected && selected.size > MAX_FILE_SIZE) {
      this.file.set(null);
      this.fileError.set('Datoteka je prevelika (najviše 20 MB).');
      return;
    }

    this.file.set(selected);
  }

  protected save(): void {
       if (this.hasFile() && !this.file() && !this.existing?.fileName) {
      this.fileError.set(this.type() === 'screenshot' ? 'Odaberite sliku.' : 'Odaberite datoteku.');
    }

    if (this.form.invalid || this.fileError()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set(null);

     const value = this.buildValue();
    const request = this.existing
      ? this.evidenceService.update(this.existing.id, value)
      : this.evidenceService.create(value);

    request.subscribe({
      next: () => this.dialogRef.close(true),
      error: (err: HttpErrorResponse) => {
        this.error.set(
          err.status === 0
            ? 'Server nije dostupan. Je li backend pokrenut?'
            : (err.error?.message ?? 'Dokaz nije spremljen.'),
        );
        this.saving.set(false);
      },
    });
  }

  private buildValue(): EvidenceFormValue {
    const v = this.form.getRawValue();
    const isAttestation = v.type === 'attestation';

    return {
      type: v.type,
      title: v.title,
      description: v.description,
      url: v.type === 'link' ? v.url : '',
      configText: v.type === 'config' ? v.configText : '',
      owner: isAttestation ? v.owner : '',
      lastReviewedAt: isAttestation ? v.lastReviewedAt : '',
      nextReviewAt: isAttestation ? v.nextReviewAt : '',
            requirementIds: this.existing ? this.existing.requirementIds : [this.data.requirementId],
      file: this.hasFile() ? this.file() : null,
    };
  }

  private updateValidators(type: EvidenceType): void {
    const c = this.form.controls;

    c.url.setValidators(
      type === 'link' ? [Validators.required, Validators.pattern(/^https?:\/\/\S+$/)] : null,
    );
    c.configText.setValidators(type === 'config' ? Validators.required : null);
    c.owner.setValidators(type === 'attestation' ? Validators.required : null);
    c.nextReviewAt.setValidators(type === 'attestation' ? Validators.required : null);

    for (const control of [c.url, c.configText, c.owner, c.nextReviewAt]) {
      control.updateValueAndValidity();
    }
  }
}