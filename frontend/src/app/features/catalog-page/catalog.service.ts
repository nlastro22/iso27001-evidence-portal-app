import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../../core/api';
import { Category, Requirement, RequirementType, Theme } from './requirement';

export interface CatalogFilters {
  type?: RequirementType;
  theme?: Theme;
  search?: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  readonly selectedCategory = signal<Category>('clause');
  readonly searchTerm = signal('');

  getRequirements(filters: CatalogFilters = {}): Observable<Requirement[]> {
    let params = new HttpParams();
    if (filters.type) params = params.set('type', filters.type);
    if (filters.theme) params = params.set('theme', filters.theme);
    if (filters.search) params = params.set('search', filters.search);

    return this.http.get<Requirement[]>(`${API_URL}/catalog`, { params });
  }

  getRequirement(id: string): Observable<Requirement> {
    return this.http.get<Requirement>(`${API_URL}/catalog/${encodeURIComponent(id)}`);
  }
}
