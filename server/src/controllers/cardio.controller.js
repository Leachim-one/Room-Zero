import { z } from 'zod';
import {
  generateCardioRoute,
  snapCoordinatesToRoads,
  getRouteElevation,
  saveUserCardioRoute,
  getUserSavedCardioRoutes,
  deleteUserSavedCardioRoute,
} from '../services/cardioRoute.service.js';
import {
  recordCardioRun,
  getUserCardioRuns,
  deleteUserCardioRun,
  derivePersonalBests,
} from '../services/cardioRun.service.js';

export const generateRouteSchema = z.object({
  body: z.object({
    start: z.object({
      lat: z.number().min(-90).max(90, 'Start latitude must be between -90 and 90'),
      lng: z.number().min(-180).max(180, 'Start longitude must be between -180 and 180'),
    }),
    targetMeters: z.number().min(100).max(50000).default(3000),
    mode: z.enum(['loop', 'out-and-back', 'custom']).default('loop'),
    preferences: z
      .object({
        green: z.boolean().optional(),
        quiet: z.boolean().optional(),
        avoidSteps: z.boolean().optional(),
      })
      .optional()
      .default({}),
    seed: z.number().optional(),
    waypoints: z
      .array(
        z.object({
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
        })
      )
      .optional(),
    destination: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .optional(),
    bearing: z.number().min(0).max(360).optional(),
    includeAlternatives: z.boolean().optional().default(true),
  }),
});

export const saveCardioRouteSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(120).optional(),
    mode: z.enum(['loop', 'out-and-back', 'custom', 'free']).default('loop'),
    distanceMeters: z.number().min(0).optional(),
    geometry: z.object({
      type: z.literal('LineString').optional().default('LineString'),
      coordinates: z
        .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
        .min(2),
    }),
    start: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .optional(),
    seed: z.number().optional(),
    turnaroundPoint: z.tuple([z.number(), z.number()]).nullable().optional(),
    turnaroundIndex: z.number().nullable().optional(),
    provider: z.string().max(80).optional(),
    attribution: z.string().max(240).optional(),
    metrics: z.record(z.any()).nullable().optional(),
  }),
});

export const snapSchema = z.object({
  body: z.object({
    coordinates: z
      .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
      .min(1)
      .max(50),
    radius: z.number().min(50).max(2000).optional().default(350),
  }),
});

export const elevationSchema = z.object({
  body: z.object({
    coordinates: z
      .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
      .min(2),
  }),
});

export const createRunSchema = z.object({
  body: z.object({
    routeId: z.string().optional().nullable(),
    startedAt: z.string().or(z.date()).optional(),
    endedAt: z.string().or(z.date()).optional(),
    movingTimeSec: z.number().min(0),
    elapsedTimeSec: z.number().min(0),
    distanceMeters: z.number().min(0),
    avgPaceSecPerKm: z.number().min(0),
    splits: z
      .array(
        z.object({
          km: z.number(),
          splitTimeSec: z.number(),
          splitPaceSecPerKm: z.number(),
        })
      )
      .optional()
      .default([]),
    track: z
      .array(
        z.object({
          lat: z.number(),
          lng: z.number(),
          timestamp: z.number(),
        })
      )
      .optional()
      .default([]),
    plannedDistanceMeters: z.number().optional().default(0),
    mode: z.enum(['loop', 'out-and-back', 'custom', 'free']).default('loop'),
    completed: z.boolean().optional().default(true),
  }),
});

/**
 * POST /api/v1/cardio/routes/generate
 */
export const handleGenerateRoute = async (req, res, next) => {
  try {
    const {
      start,
      targetMeters,
      mode,
      preferences,
      seed,
      waypoints,
      destination,
      bearing,
      includeAlternatives,
    } = req.body;

    const routeData = await generateCardioRoute({
      start,
      targetMeters,
      mode,
      preferences,
      seed,
      waypoints,
      destination,
      bearing,
      includeAlternatives,
    });

    res.status(200).json({
      success: true,
      data: routeData,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/cardio/runs
 */
export const handleRecordRun = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const result = await recordCardioRun({
      userId,
      runData: req.body,
    });

    res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/cardio/runs
 */
export const handleGetRuns = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const runs = await getUserCardioRuns(userId);

    res.status(200).json({
      success: true,
      data: runs,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/cardio/runs/:id
 */
export const handleDeleteRun = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const result = await deleteUserCardioRun(userId, id);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/cardio/snap
 * Batch snap coordinates to nearest road (up to 50 points)
 */
export const handleSnapCoordinates = async (req, res, next) => {
  try {
    const { coordinates, radius } = req.body;
    const result = await snapCoordinatesToRoads({ coordinates, radius });
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/cardio/elevation
 * Elevation profile with graceful degradation
 */
export const handleGetElevation = async (req, res, next) => {
  try {
    const { coordinates } = req.body;
    const result = await getRouteElevation({ coordinates });
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/cardio/bests
 */
export const handleGetPersonalBests = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const bests = await derivePersonalBests(userId);

    res.status(200).json({
      success: true,
      data: bests,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/cardio/saved-routes
 */
export const handleGetSavedRoutes = async (req, res, next) => {
  try {
    const routes = await getUserSavedCardioRoutes(req.user._id);
    res.status(200).json({
      success: true,
      data: routes,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/cardio/saved-routes
 */
export const handleSaveRoute = async (req, res, next) => {
  try {
    const saved = await saveUserCardioRoute({
      userId: req.user._id,
      payload: req.body,
    });
    res.status(201).json({
      success: true,
      data: saved,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/v1/cardio/saved-routes/:id
 */
export const handleDeleteSavedRoute = async (req, res, next) => {
  try {
    const result = await deleteUserSavedCardioRoute(req.user._id, req.params.id);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export default {
  handleGenerateRoute,
  handleSnapCoordinates,
  handleGetElevation,
  handleRecordRun,
  handleGetRuns,
  handleDeleteRun,
  handleGetPersonalBests,
  handleGetSavedRoutes,
  handleSaveRoute,
  handleDeleteSavedRoute,
  generateRouteSchema,
  saveCardioRouteSchema,
  snapSchema,
  elevationSchema,
  createRunSchema,
};
