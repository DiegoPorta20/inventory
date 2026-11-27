import { z } from 'zod';
import { idParam, isoDate, pageQueryShape } from '../../../shared/presentation/schema-helpers.js';

export const listAuditLogsSchema = z.object({
  userId: idParam.optional(),
  entityType: z.string().trim().max(40).optional(),
  entityId: idParam.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  search: z.string().trim().max(100).optional(),
  ...pageQueryShape,
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsSchema>;