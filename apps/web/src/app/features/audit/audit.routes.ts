import type { Routes } from '@angular/router';

export const AUDIT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/audit-list.page').then((m) => m.AuditListPage),
    title: 'Auditoría · Inventario',
  },
];
