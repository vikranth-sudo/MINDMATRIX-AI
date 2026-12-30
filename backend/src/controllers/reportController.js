import PDFDocument from 'pdfkit';
import { db } from '../models/db.js';
import { geminiService } from '../services/geminiService.js';
import { generateReportSchema, updateReportSchema } from '../validators/schemas.js';
import { AppError } from '../middleware/errorHandler.js';

const REPORT_TEMPLATES = {
  pdf_summary: 'Comprehensive PDF & Document Summary with Executive Overview, Section Breakdown, and Key Takeaways',
  project_report: 'Formal Project Intelligence Report with Objectives, Architecture/Status, Risks, and Recommendations',
  meeting_summary: 'Structured Meeting Summary with Attendees/Topics, Key Decisions, and Action Items',
  research_report: 'In-Depth Research Report with Methodology, Findings, Cross-Source Evidence, and Conclusions',
  comparison_report: 'Cross-Modal Comparison Report highlighting Agreements, Discrepancies, and Missing Elements',
  study_notes: 'Structured Study Notes with Core Concepts, Definitions, Bullet Summaries, and Review Questions',
  action_items: 'Prioritized Action Item List with Owners, Dependencies, and Deadlines',
  presentation_outline: 'Slide-by-Slide Presentation Outline with Titles, Talking Points, and Visual Suggestions',
};

export async function generateReport(req, res, next) {
  try {
    const parsed = generateReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { title, reportType, fileIds, instructions } = parsed.data;
    const files = await db.listFiles(req.user.id);
    const selectedFiles = files.filter((f) => fileIds.includes(f.id));
    if (!selectedFiles.length) {
      throw new AppError('No valid source files found.', 404);
    }

    const chunks = await db.getChunksByFileIds(req.user.id, fileIds);
    const fileMap = new Map(selectedFiles.map((f) => [f.id, f]));

    const sourceMetadata = selectedFiles.map((f) => ({
      fileId: f.id,
      fileName: f.file_name,
      fileType: f.file_type,
      fileSize: f.file_size,
    }));

    const contextText =
      chunks.length > 0
        ? chunks
            .slice(0, 30)
            .map((c) => {
              const fname = fileMap.get(c.file_id)?.file_name || 'Source';
              const loc = c.page_number
                ? `Page ${c.page_number}`
                : c.timestamp_start
                  ? `${c.timestamp_start}-${c.timestamp_end || ''}`
                  : `Chunk ${c.chunk_index + 1}`;
              return `[Source: ${fname} | ${c.modality} | ${loc}]\n${c.content}`;
            })
            .join('\n\n---\n\n')
        : selectedFiles.map((f) => `[Source: ${f.file_name}]\n${f.extracted_summary || 'No text extracted.'}`).join('\n\n');

    const prompt = `Generate a professional Markdown report titled "${title}".
Report Type: ${REPORT_TEMPLATES[reportType]}
Additional User Instructions: ${instructions || 'None'}

STRICT RULES:
- Cite sources accurately using [Source: filename | Page/Timestamp] from the provided data.
- Clearly separate Directly Supported Facts from AI Interpretation and Unverified Gaps.
- Format cleanly with Markdown headings, bullet points, and tables where helpful.

SOURCE DATA:
${contextText.slice(0, 32000)}`;

    const { text: content, isDemo } = await geminiService.generateText({
      prompt,
      temperature: 0.25,
    });

    const report = await db.createReport({
      userId: req.user.id,
      title,
      reportType,
      content,
      sourceFileIds: fileIds,
      sourceMetadata,
    });

    await db.logActivity(req.user.id, 'report_generated', `Generated ${reportType} report: "${title}"`, {
      reportId: report.id,
    });

    res.status(201).json({ success: true, data: { ...report, isDemo } });
  } catch (err) {
    next(err);
  }
}

export async function listReports(req, res, next) {
  try {
    const reports = await db.listReports(req.user.id);
    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
}

export async function getReport(req, res, next) {
  try {
    const report = await db.getReportById(req.params.id, req.user.id);
    if (!report) throw new AppError('Report not found.', 404);
    res.json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
}

export async function updateReport(req, res, next) {
  try {
    const parsed = updateReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const updated = await db.updateReport(req.params.id, req.user.id, parsed.data);
    if (!updated) throw new AppError('Report not found.', 404);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteReport(req, res, next) {
  try {
    const existing = await db.getReportById(req.params.id, req.user.id);
    if (!existing) throw new AppError('Report not found.', 404);
    await db.deleteReport(req.params.id, req.user.id);
    res.json({ success: true, message: 'Report deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function downloadReportPdf(req, res, next) {
  try {
    const report = await db.getReportById(req.params.id, req.user.id);
    if (!report) throw new AppError('Report not found.', 404);

    const safeName = report.title.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    doc.pipe(res);

    // Header
    doc.fontSize(10).fillColor('#6366f1').text('MINDMATRIX AI • MULTIMODAL INTELLIGENCE REPORT', { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(20).fillColor('#111827').text(report.title);
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .fillColor('#6b7280')
      .text(`Type: ${report.report_type.replace(/_/g, ' ').toUpperCase()}  |  Generated: ${new Date(report.created_at).toLocaleString()}`);
    doc.moveDown(1);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#e5e7eb').stroke();
    doc.moveDown(1);

    // Body (clean markdown markers for PDF readability)
    const lines = (report.content || '').split('\n');
    for (const line of lines) {
      if (line.startsWith('### ')) {
        doc.moveDown(0.4).fontSize(13).fillColor('#1f2937').text(line.replace(/^###\s+/, ''));
      } else if (line.startsWith('## ')) {
        doc.moveDown(0.6).fontSize(15).fillColor('#111827').text(line.replace(/^##\s+/, ''));
      } else if (line.startsWith('# ')) {
        doc.moveDown(0.8).fontSize(17).fillColor('#111827').text(line.replace(/^#\s+/, ''));
      } else {
        const cleanLine = line.replace(/\*\*/g, '');
        doc.fontSize(10.5).fillColor('#374151').text(cleanLine, { lineGap: 3 });
      }
    }

    if (report.source_metadata?.length) {
      doc.moveDown(1.2);
      doc.fontSize(13).fillColor('#111827').text('Referenced Sources');
      doc.moveDown(0.4);
      for (const s of report.source_metadata) {
        doc.fontSize(10).fillColor('#4b5563').text(`• ${s.fileName} (${s.fileType})`);
      }
    }

    doc.end();
  } catch (err) {
    next(err);
  }
}
