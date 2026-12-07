import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../../core/api';
import { AuthService } from '../auth/auth.service';

export type RequirementType = 'clause' | 'control';
export type ControlTheme = 'organizational' | 'people' | 'physical' | 'technological';

export interface ExportRequirement {
  id: string;
  type: RequirementType;
  theme: ControlTheme | null;
  title: string;
  evidenceCount: number;
  expiredCount: number;
  expiringCount: number;
}

@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  getRequirements(): Observable<ExportRequirement[]> {
    return this.http.get<ExportRequirement[]>(`${API_URL}/export/requirements`);
  }

  downloadZip(requirementIds: string[]): Observable<HttpResponse<Blob>> {
    const userId = this.auth.user()?.id;
    const headers = userId ? new HttpHeaders({ 'X-User-Id': String(userId) }) : undefined;

    return this.http.post(
      `${API_URL}/export`,
      { requirementIds },
      { headers, observe: 'response', responseType: 'blob' },
    );
  }
}
