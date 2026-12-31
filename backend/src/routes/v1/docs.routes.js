import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const openApiPath = path.resolve(__dirname, '../../docs/openapi.json');

const router = Router();

router.get('/openapi.json', (_req, res) => {
  const spec = JSON.parse(fs.readFileSync(openApiPath, 'utf8'));
  res.setHeader('Content-Type', 'application/json');
  res.status(200).json(spec);
});

router.get('/docs', (_req, res) => {
  const spec = JSON.parse(fs.readFileSync(openApiPath, 'utf8'));
  const rows = Object.entries(spec.paths)
    .flatMap(([routePath, methods]) =>
      Object.entries(methods).map(([method, op]) => ({
        method: method.toUpperCase(),
        routePath,
        tag: op.tags?.[0] || 'General',
        summary: op.summary || ''
      }))
    );

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${spec.info.title} - OpenAPI Docs</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 960px; color: #0f172a; padding: 0 1rem; }
    h1 { margin-bottom: 0.25rem; }
    .meta { color: #475569; margin-bottom: 1.5rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
    th, td { border-bottom: 1px solid #e2e8f0; text-align: left; padding: 0.6rem 0.5rem; font-size: 0.92rem; }
    .method { font-weight: 700; font-family: monospace; color: #0369a1; }
    .path { font-family: monospace; }
  </style>
</head>
<body>
  <h1>${spec.info.title}</h1>
  <p class="meta">Version ${spec.info.version} &bull; <a href="/api/v1/openapi.json">Download OpenAPI 3.0.3 JSON</a></p>
  <p>${spec.info.description}</p>
  <table>
    <thead><tr><th>Tag</th><th>Method</th><th>Endpoint</th><th>Summary</th></tr></thead>
    <tbody>
      ${rows.map((r) => `<tr><td>${r.tag}</td><td class="method">${r.method}</td><td class="path">/api/v1${r.routePath}</td><td>${r.summary}</td></tr>`).join('')}
    </tbody>
  </table>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
});

export default router;
