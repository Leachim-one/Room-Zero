import React, { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFeatureToggles } from '../context/FeatureTogglesContext';
import { useToast } from '../context/ToastContext';
import { getFeatureDefinition } from '../config/featureRegistry';
import FeatureDisabledScreen from './FeatureDisabledScreen';

export function FeatureRouteGuard({ featureId = null, featureResolver = null, children }) {
  const params = useParams();
  const navigate = useNavigate();
  const resolvedFeatureId =
    typeof featureResolver === 'function' ? featureResolver(params) : featureId;
  const { isFeatureEnabled, loaded, saving, hasNavigatedInApp } = useFeatureToggles();
  const toast = useToast();
  const toastedKeyRef = useRef(null);

  const enabled = isFeatureEnabled(resolvedFeatureId);
  const waitingForEnableSave = saving && enabled;
  const shouldRedirect = loaded && !enabled && hasNavigatedInApp;
  const label = getFeatureDefinition(resolvedFeatureId)?.label || resolvedFeatureId;
  const shortLabel = label === 'Cognitive Drills' ? 'Drills' : label;

  useEffect(() => {
    if (shouldRedirect && toastedKeyRef.current !== resolvedFeatureId) {
      toastedKeyRef.current = resolvedFeatureId;
      toast.info(`${shortLabel} is turned off. Turn it on in Settings`);
      navigate('/', { replace: true });
    } else if (enabled) {
      toastedKeyRef.current = null;
    }
  }, [shouldRedirect, enabled, resolvedFeatureId, shortLabel, toast, navigate]);

  if (!loaded || waitingForEnableSave) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-slate-300 dark:border-slate-700 border-t-slate-900 dark:border-t-slate-100 rounded-full animate-spin" />
          <span className="text-xs uppercase tracking-widest text-slate-500 font-mono">
            {waitingForEnableSave ? 'Applying Feature Settings...' : 'Checking Feature Status...'}
          </span>
        </div>
      </div>
    );
  }

  if (!enabled) {
    if (hasNavigatedInApp) {
      return null;
    }
    return <FeatureDisabledScreen featureId={resolvedFeatureId} />;
  }

  return children;
}

export default FeatureRouteGuard;
