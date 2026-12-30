import crypto from 'crypto';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const processedEvents = new Map();
const REPLAY_WINDOW_SECONDS = 300;

export function verifyWebhookSignature(req, res, next) {
  try {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const eventId = req.headers['x-webhook-event-id'];

    if (!signature || !timestamp || !eventId) {
      return res.status(401).json({
        success: false,
        error: 'Missing webhook signature, timestamp, or event ID.',
      });
    }

    const tsNum = Number(timestamp);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > REPLAY_WINDOW_SECONDS) {
      logger.security('WEBHOOK_EXPIRED_TIMESTAMP', { eventId });
      return res.status(401).json({
        success: false,
        error: 'Webhook timestamp expired or invalid.',
      });
    }

    if (processedEvents.has(String(eventId))) {
      return res.status(409).json({
        success: false,
        error: 'Duplicate webhook event rejected.',
      });
    }

    const rawBody = req.rawBody;
    if (!rawBody) {
      return res.status(400).json({ success: false, error: 'Raw body required for signature verification.' });
    }

    const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
    const expected = crypto
      .createHmac('sha256', env.webhookSecret)
      .update(signedPayload)
      .digest('hex');

    const sigBuf = Buffer.from(String(signature), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      logger.security('WEBHOOK_INVALID_SIGNATURE', { eventId });
      return res.status(401).json({
        success: false,
        error: 'Invalid webhook signature.',
      });
    }

    processedEvents.set(String(eventId), Date.now());
    // Prune old event IDs
    if (processedEvents.size > 1000) {
      const cutoff = Date.now() - REPLAY_WINDOW_SECONDS * 1000;
      for (const [k, v] of processedEvents.entries()) {
        if (v < cutoff) processedEvents.delete(k);
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}
