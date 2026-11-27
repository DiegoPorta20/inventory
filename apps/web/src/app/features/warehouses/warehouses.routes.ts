import type { Routes } from '@angular/router';

export const WAREHOUSES_ROUTES: Routes = [
  {
    path: '',
    title: 'Almacenes · Inventario',
    loadComponent: () => import('./pages/warehouses-list.page').then((m) => m.WarehousesListPage),
  },
];
