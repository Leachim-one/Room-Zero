import { getModuleByFlagKey, getModuleById } from './moduleRegistry.js';
import { isModuleEnabledForUser } from './moduleFlags.service.js';
import { ApiError } from '../../utils/ApiError.js';

/**
 * Express middleware gating Phase 1+ expansion module endpoints behind user feature flags.
 * When off, returns 403 `module_disabled` without deleting or altering stored data.
 */
export function requireModule(idOrFlagKey) {
  return async (req, res, next) => {
    try {
      const key =
        typeof idOrFlagKey === 'function' ? idOrFlagKey(req) : idOrFlagKey;
      if (!key) return next();

      const enabled = await isModuleEnabledForUser(req.user?._id, key);
      if (!enabled) {
        const mod = getModuleById(key) || getModuleByFlagKey(key);
        const label = mod?.label || key;
        return next(
          ApiError.forbidden(`${label} is turned off. Turn it on in Settings -> Modules.`, {
            code: 'module_disabled',
            details: {
              moduleId: mod?.id || key,
              flagKey: mod?.flagKey || key,
            },
          })
        );
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
