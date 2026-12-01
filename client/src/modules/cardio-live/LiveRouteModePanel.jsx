import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Navigation,
  Play,
  Square,
  Volume2,
  VolumeX,
  AlertTriangle,
  CheckCircle2,
  X,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { createLiveRouteTracker } from './liveRouteCore';
import { createBrowserCardioAdapter } from './browserAdapters';

function formatElapsed(ms) {
  const sec = Math.floor((ms || 0) / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatPace(secPerKm) {
  if (!secPerKm || !Number.isFinite(secPerKm)) return '--:-- /km';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

export default function LiveRouteModePanel({ initialCoords = [6.435, 3.448], onClose, onSaved }) {
  const toast = useToast();
  const mapDivRef = useRef(null);
  const mapRef = useRef(null);
  const plannedLineRef = useRef(null);
  const coveredLineRef = useRef(null);
  const markerRef = useRef(null);
  const trackerRef = useRef(null);
  const adapterRef = useRef(null);

  const [targetKm, setTargetKm] = useState(3);
  const [voiceOn, setVoiceOn] = useState(true);
  const [running, setRunning] = useState(false);
  const [wakeLocked, setWakeLocked] = useState(false);
  const [goalPromptOpen, setGoalPromptOpen] = useState(false);
  const [rerouting, setRerouting] = useState(false);
  const [destPoint, setDestPoint] = useState(null);
  const [stats, setStats] = useState({
    distanceMeters: 0,
    remainingMeters: 3000,
    elapsedMs: 0,
    paceSecPerKm: null,
    headingDeg: 0,
    rerouteCount: 0,
    nextTurn: null,
  });

  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return undefined;
    const map = L.map(mapDivRef.current, { zoomControl: true }).setView(initialCoords, 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    plannedLineRef.current = L.polyline([], { color: '#4f46e5', weight: 4, dashArray: '6,6' }).addTo(map);
    coveredLineRef.current = L.polyline([], { color: '#10b981', weight: 5 }).addTo(map);
    markerRef.current = L.circleMarker(initialCoords, {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: '#10b981',
      fillOpacity: 1,
    }).addTo(map);

    map.on('click', (e) => {
      setDestPoint({ lat: e.latlng.lat, lng: e.latlng.lng });
      toast.success('Destination pinned on map. Tap Start Live Route.');
    });

    mapRef.current = map;
    return () => {
      adapterRef.current?.stopGeolocation();
      adapterRef.current?.releaseWakeLock();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const requestReroute = async (curPt) => {
    if (!destPoint || rerouting) return;
    setRerouting(true);
    try {
      const res = await api.post('/cardio-live/reroute', {
        from: [curPt.lng, curPt.lat],
        to: [destPoint.lng, destPoint.lat],
      });
      const coords = (res.data?.data?.coords || []).map(([lng, lat]) => ({ lat, lng }));
      const turns = res.data?.data?.turns || [];
      if (coords.length >= 2) {
        trackerRef.current?.applyReroute(coords, turns);
        plannedLineRef.current?.setLatLngs(coords.map((c) => [c.lat, c.lng]));
        if (voiceOn) adapterRef.current?.speakCue('Off route detected. Recalculated your route.');
      }
    } catch {
      // Keep running with existing distance intact
    } finally {
      setRerouting(false);
    }
  };

  const handleStart = async () => {
    const adapter = createBrowserCardioAdapter();
    adapterRef.current = adapter;
    const locked = await adapter.requestWakeLock();
    setWakeLocked(locked);

    const targetMeters = Math.max(200, Math.round(Number(targetKm || 3) * 1000));
    const tracker = createLiveRouteTracker({
      targetDistanceMeters: targetMeters,
      routeCoords: destPoint
        ? [{ lat: initialCoords[0], lng: initialCoords[1] }, destPoint]
        : [],
    });
    trackerRef.current = tracker;
    setRunning(true);
    setGoalPromptOpen(false);

    if (voiceOn) adapter.speakCue(`Live route started. Target ${targetKm} kilometres.`);
    api.post('/cardio-live/cue', { trigger: 'bf_start' }).catch(() => {});

    adapter.startGeolocation(
      (fix) => {
        const res = tracker.pushPoint(fix);
        setStats(res.state);
        if (res.accepted) {
          markerRef.current?.setLatLng([fix.lat, fix.lng]);
          mapRef.current?.panTo([fix.lat, fix.lng], { animate: true });
          coveredLineRef.current?.setLatLngs(res.state.smoothedPath.map((p) => [p.lat, p.lng]));
        }
        for (const ev of res.events || []) {
          if (ev.type === 'turn_cue' && voiceOn) adapter.speakCue(ev.instruction);
          if (ev.type === 'halfway') {
            if (voiceOn) adapter.speakCue('Halfway there. Keep steady form.');
            api.post('/cardio-live/cue', { trigger: 'bf_mid' }).catch(() => {});
          }
          if (ev.type === 'last_500m' && voiceOn) {
            adapter.speakCue('Last 500 metres. Finish strong.');
          }
          if (ev.type === 'goal_reached') {
            adapter.playDistanceAlarm();
            if (voiceOn) adapter.speakCue('Target distance reached!');
            setGoalPromptOpen(true);
          }
        }
        if (res.shouldReroute) {
          requestReroute(fix);
        }
      },
      () => {
        toast.error('Location access denied or unavailable. Check browser permissions.');
      }
    );
  };

  const handleStopAndSave = async () => {
    adapterRef.current?.stopGeolocation();
    await adapterRef.current?.releaseWakeLock();
    setWakeLocked(false);
    setRunning(false);
    setGoalPromptOpen(false);

    const st = trackerRef.current?.getState();
    if (!st || st.distanceMeters < 10) {
      toast.success('Live session stopped (under 10m — not saved).');
      return;
    }

    try {
      await api.post('/cardio-live/sessions', {
        targetDistanceMeters: st.targetDistanceMeters,
        distanceMeters: st.distanceMeters,
        durationSec: Math.max(1, Math.round(st.elapsedMs / 1000)),
        paceSecPerKm: st.paceSecPerKm,
        rerouteCount: st.rerouteCount,
        filteredPath: st.filteredPath.map((p) => [p.lng, p.lat, p.ts]),
      });
      toast.success('Live route saved to Body Forge history!');
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save live route.');
    }
  };

  return (
    <div
      data-testid="cardio-live-route-panel"
      className="rounded-[16px] border border-[var(--accent-border)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Navigation className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Live Route Mode (OSM · Turn-by-Turn · Auto-Reroute)
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-[10px] border border-[var(--border-subtle)] text-[var(--text-muted)]"
          aria-label="Close Live Route Mode"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Honest Web Limitations Banner */}
      <div className="p-3 rounded-[10px] border border-[var(--warning-border)] bg-[var(--warning-soft)] text-xs text-[var(--text-primary)] flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
        <span>
          <strong>Web Browser Note:</strong> Mobile browsers can pause GPS when the screen locks or
          the tab is backgrounded (Wake Lock helps keep the screen awake while open), and audio cues
          require tapping Start first. Tracking &amp; reroute logic lives in a platform-independent
          core ready for Capacitor/React Native background GPS later.
        </span>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span>Target (km):</span>
          <input
            type="number"
            min="0.5"
            max="42"
            step="0.5"
            disabled={running}
            value={targetKm}
            onChange={(e) => setTargetKm(e.target.value)}
            className="w-20 min-h-[44px] px-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] font-mono text-sm text-[var(--text-primary)]"
          />
        </label>

        {!running ? (
          <button
            type="button"
            onClick={handleStart}
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" />
            Start Live Route
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopAndSave}
            className="min-h-[44px] px-4 rounded-[10px] bg-[var(--danger)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Square className="w-4 h-4" />
            Finish &amp; Save
          </button>
        )}

        <button
          type="button"
          onClick={() => setVoiceOn((v) => !v)}
          className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
        >
          {voiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          Voice {voiceOn ? 'ON' : 'OFF'}
        </button>

        {wakeLocked && (
          <span className="px-2.5 py-1 rounded-[8px] bg-[var(--success-soft)] text-[var(--success)] text-xs font-semibold">
            Screen Wake Lock Active
          </span>
        )}
        {rerouting && (
          <span className="inline-flex items-center gap-1 text-xs text-[var(--accent-text)] font-semibold">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Rerouting…
          </span>
        )}
      </div>

      {/* Live Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
          <div className="text-[var(--text-muted)]">Distance</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {(stats.distanceMeters / 1000).toFixed(2)} km
          </div>
        </div>
        <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
          <div className="text-[var(--text-muted)]">Elapsed</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {formatElapsed(stats.elapsedMs)}
          </div>
        </div>
        <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
          <div className="text-[var(--text-muted)]">Pace</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {formatPace(stats.paceSecPerKm)}
          </div>
        </div>
        <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
          <div className="text-[var(--text-muted)]">Remaining · Heading</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {(stats.remainingMeters / 1000).toFixed(2)} km · {stats.headingDeg}°
          </div>
        </div>
      </div>

      {stats.nextTurn && (
        <div className="p-3 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-tint)] text-xs font-semibold text-[var(--text-primary)]">
          Next turn ({stats.nextTurn.distanceMeters}m): {stats.nextTurn.instruction}
        </div>
      )}

      {/* Goal Reached Prompt */}
      {goalPromptOpen && (
        <div className="p-4 rounded-[12px] border border-[var(--success-border)] bg-[var(--success-soft)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <CheckCircle2 className="w-5 h-5 text-[var(--success)]" />
            Target distance reached! Finish and save, or keep going?
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleStopAndSave}
              className="min-h-[40px] px-3.5 rounded-[8px] bg-[var(--success)] text-white font-semibold"
            >
              Finish &amp; Save
            </button>
            <button
              type="button"
              onClick={() => setGoalPromptOpen(false)}
              className="min-h-[40px] px-3.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold"
            >
              Continue Running
            </button>
          </div>
        </div>
      )}

      {/* Leaflet OpenStreetMap Canvas */}
      <div
        ref={mapDivRef}
        className="w-full h-[320px] sm:h-[380px] rounded-[12px] border border-[var(--border-subtle)] overflow-hidden z-0"
      />
      <p className="text-[11px] text-[var(--text-muted)]">
        Tip: Tap anywhere on the map before starting to pin an optional destination for auto-rerouting.
      </p>
    </div>
  );
}
