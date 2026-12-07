import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './features/auth/auth.guard';
import { MainLayout } from './core/layout/main-layout/main-layout';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Prijava',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page/login-page').then((m) => m.LoginPage),
  },

  {
    path: '',
    component: MainLayout,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        title: 'Dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'katalog',
        title: 'Katalog zahtjeva',
        loadComponent: () =>
          import('./features/catalog-page/catalog-page').then((m) => m.CatalogPage),
      },
      {
        path: 'katalog/:id',
        title: 'Detalji zahtjeva',
        loadComponent: () =>
          import('./features/catalog-page/requirement-detail/requirement-detail').then(
            (m) => m.RequirementDetail,
          ),
      },
      {
        path: 'dokazi',
        title: 'Arhiva dokaza',
        loadComponent: () =>
          import('./features/evidence-portal/evidence-portal').then((m) => m.EvidencePortal),
      },
      {
        path: 'export',
        title: 'Export za reviziju',
        loadComponent: () => import('./features/export-page/export-page').then((m) => m.ExportPage),
      },
    ],
  },

  { path: '**', redirectTo: 'dashboard' },
];
