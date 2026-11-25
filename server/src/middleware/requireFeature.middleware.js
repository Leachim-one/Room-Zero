import { getFeatureById } from '../config/featureRegistry.js';
import { isFeatureEnabledForUser } from '../services/featureToggleGuard.service.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Middleware enforcing user-configured Settings feature toggles.
 * Deliberately orthogonal to progression unlocks: NEVER bypassed by UNLOCK_ALL or admin role.
 * Turning a feature off never deletes data and rejects requests with 403 code `feature_disabled`.
 *
 * @param {string | Function} featureResolver
 */
export function requireFeature(featureResolver) {
  return async (req, res, next) => {
    try {
      const featureId =
        typeof featureResolver === 'function' ? featureResolver(req) : featureResolver;
      if (!featureId) return next();

      const userId = req.user?._id;
      const enabled = await isFeatureEnabledForUser(userId, featureId);
      if (!enabled) {
        const def = getFeatureById(featureId);
        const label = def?.label || featureId;
        return next(
          ApiError.forbidden(
            `${label} is turned off. Turn it on in Settings.`,
            {
              code: 'feature_disabled',
              details: {
                featureId,
                featureLabel: label,
              },
            }
          )
        );
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}
