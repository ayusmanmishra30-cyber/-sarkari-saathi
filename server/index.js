import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { extract, llmProvider } from './extract.js';

const PORT = Number(process.env.PORT) || 3000;
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, llm: llmProvider() });
});

app.post('/api/extract', async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 2000) : '';
  if (!text) return res.status(400).json({ error: 'text is required' });
  res.json(await extract(text));
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));

if (existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.get('/', (_req, res) => res.type('text').send('Frontend not built. Run `npm run build` (or use `npm run dev` for development).'));
}

app.listen(PORT, '0.0.0.0', () => {
  const llm = llmProvider();
  console.log(`Sarkari Saathi running at http://localhost:${PORT}`);
  console.log(llm ? `Extraction: ${llm} LLM (rule-based fallback on error)` : 'Extraction: rule-based parser (no API key set)');
});
