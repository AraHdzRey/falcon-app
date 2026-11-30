import { Router } from 'express';
import { requireAuth, requireRole } from '../middlewares/auth.middleware';
import type { TokenService } from '../services/token.service';
import type { AuthRepository } from '../types/auth';
import type { ModulesRepository } from '../types/modules';
import { readPagination } from './validation';

export const createAuditRouter = (
  authRepository: AuthRepository,
  repository: ModulesRepository,
  tokens: TokenService,
): Router => {
  const router = Router();
  router.get(
    '/admin/audit',
    requireAuth(authRepository, tokens),
    requireRole('administrador', 'auditor', 'ti'),
    async (req, res, next) => {
      const pagination = readPagination(req.query.page, req.query.pageSize);
      if (!pagination) {
        res.status(400).json({ status: 'error', message: 'Paginación inválida' });
        return;
      }
      try {
        const scope = res.locals.authUser?.role === 'administrador'
          ? 'full'
          : 'technical';

        const result = await repository.listAudit(
          pagination.page,
          pagination.pageSize,
          scope,
        );

        const items = scope === 'full'
          ? result.items
          : result.items.map((item) => ({
              id: item.id,
              event: item.event,
              entity: item.entity,
              createdAt: item.createdAt,
              actorEmployeeNumber: null,
              entityId: null,
              details: {},
            }));

        res.status(200).json({
          status: 'ok',
          items,
          total: result.total,
          ...pagination,
        });
      } catch (error) {
        next(error);
      }
    },
  );
  return router;
};
