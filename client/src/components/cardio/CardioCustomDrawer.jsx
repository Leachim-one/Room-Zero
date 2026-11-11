import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useMap, Polyline, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import {
  computePathDistanceMeters,
  adaptiveSimplifyPath,
  autoCloseLoopCheck,
  haversineDistanceMeters,
} from '../../utils/cardioTrackingUtils.js';
import {
  Undo,
  Trash2,
  Check,
  X,
  Sparkles,
  AlertCircle,
  Move,
  Plus,
} from 'lucide-react';

const createWaypointIcon = (index, isStart, isEnd) => {
  const bg = isStart
    ? 'bg-emerald-500 text-white'
    : isEnd
    ? 'bg-orange-600 text-white'
    : 'bg-cyan-400 text-slate-950 font-black';

  return L.divIcon({
    className: 'custom-waypoint-marker',
    html: `
      <div class="w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] shadow-md border-2 border-white dark:border-slate-900 ${bg} cursor-grab active:cursor-grabbing hover:scale-110 transition-transform">
        ${isStart ? 'S' : isEnd ? 'F' : index + 1}
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
};

/**
 * CardioCustomDrawer
 * Overlay and interaction layer for Freehand Custom Path Drawing & Waypoint Reshaping
 */
export const CardioCustomDrawer = ({
  isDrawingMode,
  setIsDrawingMode,
  rawStroke,
  setRawStroke,
  waypoints,
  setWaypoints,
  onSnapToRoads,
  isSnapping,
  snapError,
  onRetrySnap,
  onAcceptStraightLine,
  onClearDrawing,
}) => {
  const map = useMap();
  const isMouseDownRef = useRef(false);
  const debounceTimerRef = useRef(null);

  // Disable Leaflet map dragging & zooming during active drawing mode
  useEffect(() => {
    if (!map) return;
    if (isDrawingMode) {
      map.dragging.disable();
      map.touchZoom.disable();
      map.doubleClickZoom.disable();
      map.scrollWheelZoom.disable();
    } else {
      map.dragging.enable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      map.scrollWheelZoom.enable();
    }
  }, [map, isDrawingMode]);

  // Pointer & drag event listeners for freehand drawing & clicking
  useEffect(() => {
    if (!map || !isDrawingMode) return;
    const container = map.getContainer();
    if (!container) return;

    const handlePointerDown = (e) => {
      // Only handle primary pointer (left click / single touch)
      if (e.button !== undefined && e.button !== 0) return;
      isMouseDownRef.current = true;
      try {
        const latlng = map.mouseEventToLatLng(e);
        if (latlng) {
          setRawStroke((prev) => [...prev, { lat: latlng.lat, lng: latlng.lng }]);
        }
      } catch (err) {}
    };

    const handlePointerMove = (e) => {
      if (!isMouseDownRef.current) return;
      try {
        const latlng = map.mouseEventToLatLng(e);
        if (!latlng) return;
        setRawStroke((prev) => {
          if (prev.length === 0) return [{ lat: latlng.lat, lng: latlng.lng }];
          const last = prev[prev.length - 1];
          const dist = haversineDistanceMeters(last, latlng);
          if (dist >= 2.0) {
            return [...prev, { lat: latlng.lat, lng: latlng.lng }];
          }
          return prev;
        });
      } catch (err) {}
    };

    const handlePointerUp = () => {
      isMouseDownRef.current = false;
    };

    // Also support click to append point
    const handleMapClick = (e) => {
      if (e.latlng) {
        setRawStroke((prev) => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
      }
    };

    container.addEventListener('pointerdown', handlePointerDown);
    container.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('mouseup', handlePointerUp);
    map.on('click', handleMapClick);

    return () => {
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('mouseup', handlePointerUp);
      map.off('click', handleMapClick);
    };
  }, [map, isDrawingMode, setRawStroke]);

  // Handle undo last point
  const handleUndo = useCallback(() => {
    setRawStroke((prev) => (prev.length > 0 ? prev.slice(0, -1) : []));
  }, [setRawStroke]);

  // Handle waypoint reposition drag with debounce
  const handleWaypointDragEnd = (index, e) => {
    const newPos = e.target.getLatLng();
    const updated = [...waypoints];
    updated[index] = { lat: newPos.lat, lng: newPos.lng };
    setWaypoints(updated);

    // Debounce re-route snap request (~300ms)
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      onSnapToRoads(updated, { skipRDP: true });
    }, 320);
  };

  // Handle remove specific waypoint
  const handleRemoveWaypoint = (index) => {
    if (waypoints.length <= 2) return;
    const updated = waypoints.filter((_, i) => i !== index);
    setWaypoints(updated);
    onSnapToRoads(updated, { skipRDP: true });
  };

  // Convert raw stroke to polyline positions format [lat, lng]
  const rawPolylinePositions = rawStroke.map((p) => [p.lat, p.lng]);
  const measuredDistanceMeters = computePathDistanceMeters(rawStroke);
  const measuredDistanceKm = (measuredDistanceMeters / 1000).toFixed(2);

  return (
    <>
      {/* 1. Raw Stroke High-Contrast Polyline (while drawing) */}
      {rawPolylinePositions.length > 1 && (
        <Polyline
          positions={rawPolylinePositions}
          pathOptions={{
            color: '#06b6d4', // High-contrast cyan
            weight: 5,
            opacity: 0.85,
            dashArray: isDrawingMode ? '6, 6' : undefined,
            lineCap: 'round',
            lineJoin: 'round',
          }}
        />
      )}

      {/* 2. Interactive Draggable Waypoint Markers (after snapping or placing points) */}
      {!isDrawingMode &&
        waypoints.map((wp, idx) => {
          const isStart = idx === 0;
          const isEnd = idx === waypoints.length - 1;

          return (
            <Marker
              key={`wp-${idx}-${wp.lat.toFixed(5)}-${wp.lng.toFixed(5)}`}
              position={[wp.lat, wp.lng]}
              icon={createWaypointIcon(idx, isStart, isEnd)}
              draggable={true}
              eventHandlers={{
                dragend: (e) => handleWaypointDragEnd(idx, e),
              }}
            >
              <Popup className="font-mono text-xs">
                <div className="space-y-1.5 p-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Waypoint #{idx + 1}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {wp.lat.toFixed(5)}, {wp.lng.toFixed(5)}
                  </div>
                  <div className="pt-1 flex items-center gap-2">
                    {waypoints.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveWaypoint(idx)}
                        className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-[10px] font-bold"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
    </>
  );
};

export default CardioCustomDrawer;
