import { db } from '../models/db.js';
import { isGeminiConfigured, isSupabaseConfigured } from '../config/env.js';

export async function getDashboardOverview(req, res, next) {
  try {
    const [files, conversations, reports, activities] = await Promise.all([
      db.listFiles(req.user.id),
      db.listConversations(req.user.id),
      db.listReports(req.user.id),
      db.listActivity(req.user.id, 15),
    ]);

    const processedFiles = files.filter((f) => f.processing_status === 'completed').length;
    const processingFiles = files.filter((f) => ['queued', 'processing', 'uploaded'].includes(f.processing_status)).length;
    const totalStorageBytes = files.reduce((sum, f) => sum + (Number(f.file_size) || 0), 0);

    const modalityCounts = files.reduce((acc, f) => {
      acc[f.file_type] = (acc[f.file_type] || 0) + 1;
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        stats: {
          totalFiles: files.length,
          processedFiles,
          processingFiles,
          totalConversations: conversations.length,
          totalReports: reports.length,
          totalStorageBytes,
          modalityCounts,
        },
        recentFiles: files.slice(0, 6),
        recentConversations: conversations.slice(0, 5),
        recentActivities: activities,
        systemStatus: {
          geminiConnected: isGeminiConfigured(),
          supabaseConnected: isSupabaseConfigured(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getActivityLogs(req, res, next) {
  try {
    const limit = Math.min(parseInt(req.query.limit || '50', 10), 100);
    const activities = await db.listActivity(req.user.id, limit);
    res.json({ success: true, data: activities });
  } catch (err) {
    next(err);
  }
}
