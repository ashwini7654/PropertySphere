import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { forbidden, notFound } from '../utils/errors.js';

const idParamSchema = z.object({ id: z.string().uuid() });

interface DocumentAccessRow {
  id: string;
  owner_id: string;
  unit_id: string | null;
  lease_id: string | null;
  maintenance_id: string | null;
  storage_key: string;
  file_name: string;
  mime_type: string;
  size_bytes: string | number;
  visibility_scope: string;
  created_at: string;
  lease_tenant_id: string | null;
  lease_owner_id: string | null;
  maintenance_assigned_to: string | null;
}

async function getAuthorizedDocument(
  db: DbPool,
  docId: string,
  user: Express.Request['user'],
): Promise<DocumentAccessRow> {
  const result = await db.query<DocumentAccessRow>(
    `SELECT d.*,
            l.tenant_id AS lease_tenant_id,
            l.owner_id AS lease_owner_id,
            mr.assigned_to AS maintenance_assigned_to
     FROM documents d
     LEFT JOIN leases l ON l.id = d.lease_id
     LEFT JOIN maintenance_requests mr ON mr.id = d.maintenance_id
     WHERE d.id = $1
     LIMIT 1`,
    [docId],
  );

  const doc = result.rows[0];
  if (!doc) {
    throw notFound('Document not found');
  }

  const isAdmin = user!.role === 'ADMIN';
  const isDocOwner = doc.owner_id === user!.id;
  const isLeaseParty = doc.lease_tenant_id === user!.id || doc.lease_owner_id === user!.id;
  const isAssignedFm =
    user!.role === 'FACILITY_MANAGER' && doc.maintenance_assigned_to === user!.id;

  if (!isAdmin && !isDocOwner && !isLeaseParty && !isAssignedFm) {
    throw forbidden('You are not authorized to access this document');
  }

  return doc;
}

export function createDocumentsRouter(db: DbPool): Router {
  const router = Router();

  router.get('/:id', authenticate, validate({ params: idParamSchema }), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof idParamSchema>;
      const doc = await getAuthorizedDocument(db, id, req.user);
      res.status(200).json({
        data: {
          id: doc.id,
          ownerId: doc.owner_id,
          unitId: doc.unit_id,
          leaseId: doc.lease_id,
          maintenanceId: doc.maintenance_id,
          fileName: doc.file_name,
          mimeType: doc.mime_type,
          sizeBytes: Number(doc.size_bytes),
          visibilityScope: doc.visibility_scope,
          createdAt: doc.created_at,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/:id/download',
    authenticate,
    validate({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const doc = await getAuthorizedDocument(db, id, req.user);
        res.status(200).json({
          data: {
            id: doc.id,
            fileName: doc.file_name,
            mimeType: doc.mime_type,
            storageKey: doc.storage_key,
            downloadUrl: `/sandbox-storage/${doc.storage_key}`,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
