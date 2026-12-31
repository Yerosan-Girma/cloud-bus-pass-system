import { ApiError } from '../utils/ApiError.js';
import { HTTP_STATUS, USER_ROLES, ACCOUNT_STATUS } from '../constants/index.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { User, BusOperator, OperatorStaff, Trip } from '../models/index.js';
import { Op } from 'sequelize';

export async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(
      new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication token missing', {
        code: 'AUTH_TOKEN_MISSING'
      })
    );
  }

  const token = authHeader.slice(7).trim();
  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return next(
      new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Invalid or expired authentication token', {
        code: 'AUTH_TOKEN_INVALID'
      })
    );
  }

  try {
    const user = await User.findByPk(decoded.sub);
    if (!user) {
      return next(
        new ApiError(HTTP_STATUS.UNAUTHORIZED, 'User account not found', {
          code: 'AUTH_USER_NOT_FOUND'
        })
      );
    }

    if (user.status !== ACCOUNT_STATUS.ACTIVE) {
      return next(
        new ApiError(HTTP_STATUS.FORBIDDEN, `Account is ${user.status.toLowerCase()}`, {
          code: 'ACCOUNT_INACTIVE'
        })
      );
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuthenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  try {
    const decoded = verifyAccessToken(authHeader.slice(7).trim());
    req.user = { id: decoded.sub, role: decoded.role };
  } catch {
    // Ignore invalid/expired token on optional auth routes such as logout
  }
  return next();
}

export function authorize(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map((r) => String(r).toUpperCase());

  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication required', {
          code: 'AUTH_REQUIRED'
        })
      );
    }

    const userRole = String(req.user.role || '').toUpperCase();
    if (normalizedAllowed.length > 0 && !normalizedAllowed.includes(userRole)) {
      return next(
        new ApiError(HTTP_STATUS.FORBIDDEN, 'Insufficient role permissions', {
          code: 'FORBIDDEN'
        })
      );
    }

    return next();
  };
}

/**
 * Resolve all operator IDs a user owns or is actively assigned to.
 */
export async function getUserOperatorIds(userId) {
  const [owned, staffed] = await Promise.all([
    BusOperator.findAll({ where: { ownerUserId: userId }, attributes: ['id'] }),
    OperatorStaff.findAll({ where: { userId, isActive: true }, attributes: ['operatorId'] })
  ]);

  const ids = new Set([
    ...owned.map((o) => o.id),
    ...staffed.map((s) => s.operatorId)
  ]);
  return Array.from(ids);
}

/**
 * Enforce operator isolation so OPERATOR users only manage their own operator scope.
 */
export function requireOperatorScope(extractOperatorId = (req) => req.params.operatorId || req.body.operatorId) {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        return next(new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication required', { code: 'AUTH_REQUIRED' }));
      }
      if (req.user.role === USER_ROLES.ADMIN) {
        return next();
      }
      if (req.user.role !== USER_ROLES.OPERATOR) {
        return next(new ApiError(HTTP_STATUS.FORBIDDEN, 'Operator access required', { code: 'FORBIDDEN' }));
      }

      const operatorIds = await getUserOperatorIds(req.user.id);
      req.operatorIds = operatorIds;

      const targetOperatorId = extractOperatorId(req);
      if (targetOperatorId && !operatorIds.includes(targetOperatorId)) {
        return next(
          new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied for this bus operator', {
            code: 'OPERATOR_SCOPE_FORBIDDEN'
          })
        );
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Enforce inspector trip assignment verification.
 */
export function requireInspectorTripScope(extractTripId = (req) => req.params.tripId || req.body.tripId) {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        return next(new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Authentication required', { code: 'AUTH_REQUIRED' }));
      }
      if (req.user.role === USER_ROLES.ADMIN) {
        return next();
      }
      if (req.user.role !== USER_ROLES.INSPECTOR) {
        return next(new ApiError(HTTP_STATUS.FORBIDDEN, 'Inspector access required', { code: 'FORBIDDEN' }));
      }

      const tripId = extractTripId(req);
      if (!tripId) return next();

      const operatorIds = await getUserOperatorIds(req.user.id);
      const trip = await Trip.findOne({
        where: {
          id: tripId,
          [Op.or]: [
            { inspectorUserId: req.user.id },
            ...(operatorIds.length ? [{ operatorId: { [Op.in]: operatorIds } }] : [])
          ]
        }
      });

      if (!trip) {
        return next(
          new ApiError(HTTP_STATUS.FORBIDDEN, 'Inspector is not authorized for this trip', {
            code: 'INSPECTOR_SCOPE_FORBIDDEN'
          })
        );
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
