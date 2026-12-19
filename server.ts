/**
 * @fileoverview Full-Stack Express + Vite Server Entry Point for NagarSetu (नगरसेतू)
 *
 * Feature Description:
 * Boots the Node/Express backend on port 3000, exposes the server-side Gemini grievance
 * routing API (/api/verify-complaint) and health check (/api/health), mounts Vite's
 * development middleware when NODE_ENV !== 'production', and serves the compiled dist/
 * bundle in production. Keeps GEMINI_API_KEY strictly on the server side.
 *
 * Use Cases:
 * 1. Development runtime (`npm run dev` via tsx server.ts) with live Vite module serving.
 * 2. Production deployment (`npm run start` via node server.ts) serving built static assets.
 * 3. Proxying citizen evidence and text to Gemini without exposing credentials to browsers.
 */

import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_CONFIG, GEMINI_CONFIG } from './src/config/appConfig.ts';
import { handleGenerateEscalation } from './src/server/generateEscalationRoute.ts';
import { handleReverseGeocode } from './src/server/reverseGeocodeRoute.ts';
import { handleVerifyComplaint } from './src/server/verifyComplaintRoute.ts';
import { logFunctionCall } from './src/utils/logger.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Configures and starts the Express HTTP server with API routes and frontend serving.
 */
async function startServer(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || API_CONFIG.port;

  logFunctionCall('server', 'startServer', {
    isProduction,
    port,
    geminiModel: GEMINI_CONFIG.modelName,
  });

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: API_CONFIG.maxPayloadBytesLabel }));

  // Lightweight health endpoint (does not expose secrets or sensitive environment values)
  app.get(API_CONFIG.healthEndpoint, (_req, res) => {
    logFunctionCall('server', 'healthCheck', { status: 'ok' });
    res.status(200).json({
      status: 'ok',
      service: 'NagarSetu',
      model: GEMINI_CONFIG.modelName,
    });
  });

  // Server-side multimodal complaint verification and authority routing route
  app.post(API_CONFIG.verifyComplaintEndpoint, handleVerifyComplaint);

  // Server-side live SLA breach escalation notice generation route
  app.post(API_CONFIG.generateEscalationEndpoint, handleGenerateEscalation);

  // Server-side OpenStreetMap Nominatim reverse-geocode enrichment route (enrichment only)
  app.get(API_CONFIG.reverseGeocodeEndpoint, handleReverseGeocode);

  // Explicit JSON error handler for oversized payloads or malformed JSON
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.too.large') {
        res.status(413).json({
          ok: false,
          code: 'PAYLOAD_TOO_LARGE',
          error: 'The captured photo is too large to upload. Please retake the photo.',
        });
        return;
      }
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_JSON',
          error: 'Malformed JSON request body.',
        });
        return;
      }
      next(err);
    }
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.info(`[INFO][server] NagarSetu server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((error) => {
  console.error('[ERROR][server] Failed to start NagarSetu server:', error);
  process.exit(1);
});
