import React, { useEffect, useRef } from 'react';
import { Navigate } from 'react-router-dom';
import { useModuleRegistry } from './ModuleRegistryContext';
import { useToast } from '../../context/ToastContext';
import { getModuleById } from './moduleRegistry';

/**
 * Route guard for Phase 1+ modules.
 * Standing Rule: When a module flag is OFF, hide from navbar and redirect route to Dashboard (/).
 */
export function ModuleRouteGuard({ moduleId, children }) {
  const { isModuleEnabled, loaded, saving } = useModuleRegistry();
  const toast = useToast();
  const toastedRef = useRef(null);

  const enabled = isModuleEnabled(moduleId);
  const mod = getModuleById(moduleId);
  const label = mod?.label || moduleId;

  useEffect(() => {
    if (loaded && !saving && !enabled && toastedRef.current !== moduleId) {
      toastedRef.current = moduleId;
      toast.info(`${label} is turned off. Enable it in Settings → Modules.`);
    } else if (enabled) {
      toastedRef.current = null;
    }
  }, [loaded, saving, enabled, moduleId, label, toast]);

  if (!loaded || (saving && enabled)) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-[var(--border-subtle)] border-t-[var(--accent)] rounded-full animate-spin" />
          <span className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-mono">
            Checking Module Status…
          </span>
        </div>
      </div>
    );
  }

  if (!enabled) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default ModuleRouteGuard;
