import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { AuditNote } from '../domain/audit-log.js';

interface AuditStore {
  note: AuditNote;
}

/**
 * Collects, per request, what the use cases know about a change (which entity, what changed).
 * The audit interceptor turns it into one row once the request succeeds. Outside a request
 * (scripts, tests) `note` does nothing.
 */
@Injectable()
export class AuditTrail {
  private readonly storage = new AsyncLocalStorage<AuditStore>();

  /** Express middleware that opens an empty store per request. */
  middleware() {
    return (_request: Request, _response: Response, next: NextFunction): void => {
      this.storage.run({ note: {} }, next);
    };
  }

  note(note: AuditNote): void {
    const store = this.storage.getStore();
    if (!store) return;
    const { changes, ...rest } = note;
    store.note = {
      ...store.note,
      ...rest,
      changes: changes ? { ...store.note.changes, ...changes } : store.note.changes,
    };
  }

  current(): AuditNote {
    return this.storage.getStore()?.note ?? {};
  }
}