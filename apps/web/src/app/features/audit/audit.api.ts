import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { toHttpParams } from '../../core/http/api-utils';
import type { Page } from '../../shared/models/models';

export interface AuditLogEntry {
  id: number;
  userId: number | null;
  userName: string | null;
  /** Route that changed something, e.g. `PATCH /products/:id`. */
  action: string;
  entityType: string | null;
  entityId: number | null;
  summary: string | null;
  /** Field diffs are `{ from, to }`; other notes are plain values. */
  changes: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

export interface AuditFilters {
  userId?: number;
  entityType?: string;
  entityId?: number;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class AuditApi {
  private readonly http = inject(HttpClient);

  list(filters: AuditFilters): Observable<Page<AuditLogEntry>> {
    return this.http.get<Page<AuditLogEntry>>('/api/audit-logs', {
      params: toHttpParams({ ...filters }),
    });
  }
}
