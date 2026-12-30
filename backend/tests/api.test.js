import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import app from '../src/app.js';

function extractCookie(res, name) {
  const cookies = res.headers['set-cookie'] || [];
  for (const c of cookies) {
    if (c.startsWith(`${name}=`)) {
      return c.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('MINDMATRIX AI Complete Backend API Integration Tests', () => {
  const uniqueEmail = `test_${Date.now()}@mindmatrix.ai`;
  const password = 'Password123';
  const agent = request.agent(app);
  let csrf = '';
  let uploadedFileId = '';
  let conversationId = '';
  let reportId = '';

  const tempTestFile = path.resolve('tests', 'sample_spec.txt');
  const invalidTestFile = path.resolve('tests', 'bad_file.exe');

  after(() => {
    if (fs.existsSync(tempTestFile)) fs.unlinkSync(tempTestFile);
    if (fs.existsSync(invalidTestFile)) fs.unlinkSync(invalidTestFile);
  });

  it('GET /api/health returns healthy status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'healthy');
  });

  it('POST /api/auth/register rejects weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: uniqueEmail,
      password: 'weak',
      fullName: 'Test User',
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it('POST /api/auth/register creates user and sets HttpOnly cookies', async () => {
    const res = await agent.post('/api/auth/register').send({
      email: uniqueEmail,
      password,
      fullName: 'MindMatrix Tester',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    csrf = extractCookie(res, 'mm_csrf');
    assert.ok(csrf);
  });

  it('POST /api/auth/login authenticates existing user', async () => {
    const res = await agent.post('/api/auth/login').send({
      email: uniqueEmail,
      password,
    });
    assert.equal(res.status, 200);
    csrf = extractCookie(res, 'mm_csrf') || csrf;
  });

  it('GET /api/auth/me blocks unauthenticated requests', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  it('GET /api/auth/me & PATCH /api/auth/profile manage user profile', async () => {
    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, uniqueEmail);

    const patchRes = await agent
      .patch('/api/auth/profile')
      .set('X-CSRF-Token', csrf)
      .send({ fullName: 'Updated Tester' });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.full_name, 'Updated Tester');
  });

  it('POST /api/files/upload rejects unsupported file extensions', async () => {
    fs.writeFileSync(invalidTestFile, 'MZ_INVALID');
    const res = await agent
      .post('/api/files/upload')
      .set('X-CSRF-Token', csrf)
      .attach('files', invalidTestFile);
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it('POST /api/files/upload, GET /api/files, GET /api/files/:id, and PATCH /api/files/:id work end-to-end', async () => {
    fs.writeFileSync(
      tempTestFile,
      'MINDMATRIX AI Project Requirements: The platform must support PDF, Image, Audio, and Video analysis with budget tracking of $50,000.'
    );

    const res = await agent
      .post('/api/files/upload')
      .set('X-CSRF-Token', csrf)
      .attach('files', tempTestFile);

    assert.equal(res.status, 201);
    uploadedFileId = res.body.data[0].id;

    let statusRes;
    for (let i = 0; i < 70; i++) {
      await new Promise((r) => setTimeout(r, 500));
      statusRes = await agent.get(`/api/files/${uploadedFileId}/status`);
      if (statusRes.body.data.processingStatus === 'completed' || statusRes.body.data.processingStatus === 'failed') {
        break;
      }
    }
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.processingStatus, 'completed');

    const listRes = await agent.get('/api/files');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.some((f) => f.id === uploadedFileId));

    const detailRes = await agent.get(`/api/files/${uploadedFileId}`);
    assert.equal(detailRes.status, 200);
    assert.ok(detailRes.body.data.chunks.length >= 1);

    const renameRes = await agent
      .patch(`/api/files/${uploadedFileId}`)
      .set('X-CSRF-Token', csrf)
      .send({ fileName: 'renamed_spec.txt' });
    assert.equal(renameRes.status, 200);
    assert.equal(renameRes.body.data.file_name, 'renamed_spec.txt');
  });

  it('POST /api/ai/search, /summarize, /analyze, and /extract work on indexed file', async () => {
    const searchRes = await agent
      .post('/api/ai/search')
      .set('X-CSRF-Token', csrf)
      .send({ query: 'budget tracking' });
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.data.results.length >= 1);

    const sumRes = await agent
      .post('/api/ai/summarize')
      .set('X-CSRF-Token', csrf)
      .send({ fileId: uploadedFileId, style: 'concise' });
    assert.equal(sumRes.status, 200);
    assert.ok(sumRes.body.data.summary);

    const analyzeRes = await agent
      .post('/api/ai/analyze')
      .set('X-CSRF-Token', csrf)
      .send({ fileIds: [uploadedFileId], prompt: 'Identify key requirements.' });
    assert.equal(analyzeRes.status, 200);
    assert.ok(analyzeRes.body.data.analysis);

    const extractRes = await agent
      .post('/api/ai/extract')
      .set('X-CSRF-Token', csrf)
      .send({ fileId: uploadedFileId, extractType: 'entities' });
    assert.equal(extractRes.status, 200);
    assert.ok(extractRes.body.data.extracted);
  });

  it('Conversation CRUD & POST /api/ai/chat work end-to-end', async () => {
    const createRes = await agent
      .post('/api/conversations')
      .set('X-CSRF-Token', csrf)
      .send({ title: 'Initial Session', selectedFileIds: [uploadedFileId] });
    assert.equal(createRes.status, 201);
    conversationId = createRes.body.data.id;

    const chatRes = await agent
      .post('/api/ai/chat')
      .set('X-CSRF-Token', csrf)
      .send({
        conversationId,
        message: 'What is the project budget?',
        fileIds: [uploadedFileId],
        stream: false,
      });
    assert.equal(chatRes.status, 200);
    assert.ok(chatRes.body.data.sources.length >= 1);

    const listRes = await agent.get('/api/conversations');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.some((c) => c.id === conversationId));

    const getRes = await agent.get(`/api/conversations/${conversationId}`);
    assert.equal(getRes.status, 200);
    assert.ok(getRes.body.data.messages.length >= 2);

    const patchRes = await agent
      .patch(`/api/conversations/${conversationId}`)
      .set('X-CSRF-Token', csrf)
      .send({ title: 'Renamed Session' });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.title, 'Renamed Session');
  });

  it('Reports CRUD & PDF export work end-to-end', async () => {
    const genRes = await agent
      .post('/api/reports/generate')
      .set('X-CSRF-Token', csrf)
      .send({
        title: 'Test Intelligence Report',
        reportType: 'project_report',
        fileIds: [uploadedFileId],
      });
    assert.equal(genRes.status, 201);
    reportId = genRes.body.data.id;

    const listRes = await agent.get('/api/reports');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.some((r) => r.id === reportId));

    const getRes = await agent.get(`/api/reports/${reportId}`);
    assert.equal(getRes.status, 200);

    const patchRes = await agent
      .patch(`/api/reports/${reportId}`)
      .set('X-CSRF-Token', csrf)
      .send({ content: '# Updated Report Content\nVerified.' });
    assert.equal(patchRes.status, 200);

    const pdfRes = await agent.get(`/api/reports/${reportId}/pdf`);
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.headers['content-type'], /application\/pdf/);

    const delRes = await agent.delete(`/api/reports/${reportId}`).set('X-CSRF-Token', csrf);
    assert.equal(delRes.status, 200);
  });

  it('GET /api/dashboard/overview & /activity return stats and audit logs', async () => {
    const overRes = await agent.get('/api/dashboard/overview');
    assert.equal(overRes.status, 200);
    assert.ok(overRes.body.data.stats.totalFiles >= 1);

    const actRes = await agent.get('/api/dashboard/activity');
    assert.equal(actRes.status, 200);
    assert.ok(actRes.body.data.length >= 1);
  });

  it('DELETE /api/files/:id and /api/conversations/:id clean up resources', async () => {
    const delConv = await agent.delete(`/api/conversations/${conversationId}`).set('X-CSRF-Token', csrf);
    assert.equal(delConv.status, 200);

    const delFile = await agent.delete(`/api/files/${uploadedFileId}`).set('X-CSRF-Token', csrf);
    assert.equal(delFile.status, 200);
  });
});
