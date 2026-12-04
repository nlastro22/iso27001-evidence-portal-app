import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    title: 'Dashboard',
    loadComponent: () => import('./feature/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'katalog',
    title: 'Katalog zahtjeva',
    loadComponent: () => import('./feature/catalog-page/catalog-page').then((m) => m.CatalogPage),
  },
  {
    path: 'dokazi',
    title: 'Arhiva dokaza',
    loadComponent: () =>
      import('./feature/evidence-portal/evidence-portal').then((m) => m.EvidencePortal),
  },
  {
    path: 'export',
    title: 'Export za reviziju',
    loadComponent: () => import('./feature/export-page/export-page').then((m) => m.ExportPage),
  },
  { path: '**', redirectTo: 'dashboard' },
];
