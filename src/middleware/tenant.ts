import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { ApiResponse } from '../utils/api-response';

/**
 * Middleware to ensure users can only access their own airline's data
 * SUPER_ADMIN can access all airlines
 */
export const enforceTenantIsolation = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return ApiResponse.unauthorized(res, 'Authentication required');
  }

  // SUPER_ADMIN can access all airlines
  if (req.user.role === Role.SUPER_ADMIN) {
    return next();
  }

  // Airline users carry airlineId on the user. The nested airline relation
  // may be absent; do not read .airlineId off it unless it exists.
  const profile = req.user as typeof req.user & {
    airline?: { airlineId?: string | null } | null;
  };
  const queryAirlineId = req.query.airlineId;
  const queryId = Array.isArray(queryAirlineId) ? queryAirlineId[0] : queryAirlineId;
  const airlineId =
    profile.airline?.airlineId ??
    profile.airlineId ??
    (typeof queryId === 'string' ? queryId : undefined);

  if (!airlineId) {
    return ApiResponse.forbidden(res, 'No airline association found');
  }

  const requestedAirlineId =
    req.params.airlineId ||
    req.body?.airlineId ||
    (typeof queryId === 'string' ? queryId : undefined);
  const ownAirlineId = profile.airline?.airlineId ?? profile.airlineId;

  if (ownAirlineId && requestedAirlineId && requestedAirlineId !== ownAirlineId) {
    return ApiResponse.forbidden(
      res,
      'You can only access your own airline data'
    );
  }

  // Claim listing filters with req.user.airlineId.
  req.user.airlineId = airlineId;

  next();
};
