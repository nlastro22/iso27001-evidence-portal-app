import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { API_URL } from '../../core/api';
import { Theme } from '../catalog-page/requirement';

export type Status = 'green' | 'amber' | 'red';
export type StatusReason = 'valid' | 'expiring' | 'expired' | 'missing';

export interface DashboardControl {
  id: string;
  type: 'clause' | 'control';
  theme: Theme | null;
  title: string;
  parentId: string | null;
  cadenceName: string;
  cadenceDays: number;
  evidenceCount: number;
  suggestions: string[];
  status: Status;
  reason: StatusReason;
  expiresAt: string | null;
  daysLeft: number | null;
}

export interface DashboardSummary {
  total: number;
  green: number;
  amber: number;
  red: number;
  coveragePercent: number;
}

export interface DashboardData {
  generatedAt: string;
  summary: DashboardSummary;
  controls: DashboardControl[];
}

export const STATUS_LABELS: Record<Status, string> = {
  green: 'Valjano',
  amber: 'Uskoro ističe',
  red: 'Nedostaje ili isteklo',
};

export const STATUS_ICONS: Record<Status, string> = {
  green: 'check_circle',
  amber: 'schedule',
  red: 'error',
};

// Kratki opis statusa, npr. "Ističe za 12 d" (koristi se u dashboardu i katalogu)
export function statusText(control: DashboardControl): string {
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

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  readonly data = signal<DashboardData | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly coverage = computed(() => this.data()?.summary.coveragePercent ?? null);

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.http.get<DashboardData>(`${API_URL}/dashboard`).subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(
          err.status === 0
            ? 'Server nije dostupan. Je li backend pokrenut?'
            : (err.error?.message ?? 'Dashboard se nije mogao učitati.'),
        );
        this.loading.set(false);
      },
    });
  }
}
