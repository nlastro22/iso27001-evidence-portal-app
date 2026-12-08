import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../../core/api';
import { AuthService } from '../auth/auth.service';
import { Evidence, EvidenceFilters, EvidenceFormValue, EvidenceSaveResult } from './evidence';

@Injectable({ providedIn: 'root' })
export class EvidenceService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = `${API_URL}/evidence`;

  getAll(filters: EvidenceFilters = {}): Observable<Evidence[]> {
    let params = new HttpParams();
    if (filters.type) params = params.set('type', filters.type);
    if (filters.requirementId) params = params.set('requirementId', filters.requirementId);
    if (filters.search) params = params.set('search', filters.search);

    return this.http.get<Evidence[]>(this.baseUrl, { params });
  }

  create(value: EvidenceFormValue): Observable<EvidenceSaveResult> {
    return this.http.post<EvidenceSaveResult>(this.baseUrl, this.toFormData(value), {
      headers: this.userHeaders(),
    });
  }

  update(id: number, value: EvidenceFormValue): Observable<EvidenceSaveResult> {
    return this.http.put<EvidenceSaveResult>(`${this.baseUrl}/${id}`, this.toFormData(value), {
      headers: this.userHeaders(),
    });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`, { headers: this.userHeaders() });
  }

  fileUrl(id: number): string {
    return `${this.baseUrl}/${id}/file`;
  }

  private userHeaders(): HttpHeaders {
    const user = this.auth.user();
    return user ? new HttpHeaders({ 'X-User-Id': String(user.id) }) : new HttpHeaders();
  }

  private toFormData(value: EvidenceFormValue): FormData {
    const data = new FormData();
    data.append('type', value.type);
    data.append('title', value.title);
    data.append('description', value.description ?? '');
    data.append('url', value.url ?? '');
    data.append('configText', value.configText ?? '');
    data.append('owner', value.owner ?? '');
    data.append('lastReviewedAt', value.lastReviewedAt ?? '');
    data.append('nextReviewAt', value.nextReviewAt ?? '');
    data.append('requirementIds', JSON.stringify(value.requirementIds));

    if (value.file) {
      data.append('file', value.file);
    }

    return data;
  }
}