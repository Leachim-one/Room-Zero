import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { CardioRun } from '../../models/CardioRun.js';
import { CardioLivePath } from './CardioLivePath.model.js';
import { triggerMotivationEvent } from '../motivation/motivationEngine.service.js';
import { safeFetch } from '../security/safeFetch.js';
import { env } from '../../config/env.js';

const router = Router();
router.use(requireAuth);

router.post(
  '/reroute',
  validate(
    z.object({
      body: z.object({
        from: z.tuple([z.number(), z.number()]), // [lng, lat]
        to: z.tuple([z.number(), z.number()]),   // [lng, lat]
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const { from, to } = req.body;
    // Try OpenRouteService foot-walking if ORS_API_KEY is configured, otherwise OSRM public demo or honest straight fallback
    if (env.ORS_API_KEY && !env.ORS_API_KEY.includes('your_ors')) {
      try {
        const orsRes = await safeFetch(`${env.ORS_BASE_URL}/directions/foot-walking/geojson`, {
          method: 'POST',
          headers: {
            Authorization: env.ORS_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ coordinates: [from, to] }),
          allowHosts: ['api.openrouteservice.org', 'api.heigit.org'],
          timeoutMs: 6000,
        });
        if (orsRes.ok) {
          const geo = orsRes.json();
          const feat = geo?.features?.[0];
          const coords = feat?.geometry?.coordinates || [from, to];
          const steps = feat?.properties?.segments?.[0]?.steps || [];
          const turns = steps
            .filter((s) => s.instruction && Array.isArray(s.way_points))
            .map((s) => {
              const wp = coords[s.way_points[0]] || from;
              return { lng: wp[0], lat: wp[1], instruction: s.instruction, distanceMeters: Math.round(s.distance || 0) };
            });
          return res.status(200).json({
            success: true,
            data: { provider: 'openrouteservice', coords, turns },
          });
        }
      } catch {
        // Fall through cleanly
      }
    }

    // Honest straight-segment fallback when ORS key is absent or offline
    return res.status(200).json({
      success: true,
      data: {
        provider: 'direct_fallback',
        note: 'Set ORS_API_KEY in server/.env for full street-snapped turn-by-turn rerouting.',
        coords: [from, to],
        turns: [{ lng: to[0], lat: to[1], instruction: 'Head toward your destination', distanceMeters: 0 }],
      },
    });
  })
);

router.post(
  '/cue',
  validate(z.object({ body: z.object({ trigger: z.enum(['bf_start', 'bf_mid', 'bf_finish']) }) })),
  asyncHandler(async (req, res) => {
    try {
      await triggerMotivationEvent({
        userId: req.user._id,
        trigger: req.body.trigger,
        module: 'bodyforge',
        requestedChannels: ['inApp'],
      });
    } catch {
      // Non-blocking
    }
    res.status(200).json({ success: true, data: { queued: true } });
  })
);

router.post(
  '/sessions',
  validate(
    z.object({
      body: z.object({
        targetDistanceMeters: z.number().min(0).max(200000).optional().default(0),
        distanceMeters: z.number().min(1).max(200000),
        durationSec: z.number().min(1).max(86400),
        paceSecPerKm: z.number().nullable().optional(),
        rerouteCount: z.number().int().min(0).max(200).optional().default(0),
        filteredPath: z.array(z.array(z.number()).min(2).max(3)).max(20000).optional().default([]),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const distanceKm = Math.round((b.distanceMeters / 1000) * 100) / 100;
    const avgSpeedKmh = Math.round((distanceKm / (b.durationSec / 3600)) * 10) / 10;

    // Save into existing Body Forge CardioRun format + store path in new cardio_live_paths table
    let runDoc = null;
    try {
      runDoc = await CardioRun.create({
        user: req.user._id,
        mode: 'free_run',
        distanceMeters: Math.round(b.distanceMeters),
        durationSeconds: Math.round(b.durationSec),
        averagePaceSecPerKm: b.paceSecPerKm ? Math.round(b.paceSecPerKm) : null,
        averageSpeedKmh: Number.isFinite(avgSpeedKmh) ? avgSpeedKmh : 0,
        completedAt: new Date(),
      });
    } catch {
      // Preserve path even if CardioRun schema differs
    }

    const pathDoc = await CardioLivePath.create({
      userId: req.user._id,
      cardioRunId: runDoc?._id || null,
      targetDistanceMeters: b.targetDistanceMeters,
      distanceMeters: b.distanceMeters,
      durationSec: b.durationSec,
      paceSecPerKm: b.paceSecPerKm ?? null,
      rerouteCount: b.rerouteCount,
      filteredPath: b.filteredPath,
    });

    try {
      await triggerMotivationEvent({
        userId: req.user._id,
        trigger: 'bf_finish',
        module: 'bodyforge',
        requestedChannels: ['inApp'],
      });
    } catch {
      // Non-blocking
    }

    res.status(201).json({
      success: true,
      data: {
        cardioRunId: runDoc?._id ? String(runDoc._id) : null,
        livePath: pathDoc.toJSON(),
      },
    });
  })
);

router.get(
  '/paths',
  asyncHandler(async (req, res) => {
    const paths = await CardioLivePath.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.status(200).json({ success: true, data: { paths } });
  })
);

export default router;
