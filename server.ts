import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

interface RecommendBody {
  title?: unknown;
  year?: unknown;
  genre?: unknown;
  category?: unknown;
  overview?: unknown;
}

interface GeminiRecommendation {
  tagline: string;
  whyWatch: string;
  mood: string;
  similarTitles: string[];
}

function buildFallbackStatus() {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  return {
    ok: true,
    geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json(buildFallbackStatus());
  });

  app.post('/api/gemini/recommend', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as RecommendBody;
    const title = clampString(body.title, 160);
    const year = clampString(String(body.year ?? ''), 12);
    const genre = clampString(body.genre, 120);
    const category = clampString(body.category, 60);
    const overview = clampString(body.overview, 600);

    if (!title) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Smart picks are unavailable because GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const prompt = [
      `Provide a concise, family-friendly streaming guide for "${title}"`,
      year ? `(${year})` : '',
      genre ? `— Genre: ${genre}` : '',
      category ? `— Category: ${category}` : '',
      overview ? `\nSynopsis: ${overview}` : '',
      '\nReturn a short engaging tagline (max 14 words), a brief 1–2 sentence "why to watch" note, a single 2–3 word mood label, and exactly 4 real, family-appropriate similar movie/show titles users can search and watch next.',
    ]
      .filter(Boolean)
      .join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a concise, family-friendly movie and TV curator for SJ Movie Box. Only suggest real, widely known, family-safe titles.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              tagline: { type: 'string' },
              whyWatch: { type: 'string' },
              mood: { type: 'string' },
              similarTitles: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['tagline', 'whyWatch', 'mood', 'similarTitles'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText) as Partial<GeminiRecommendation>;

      const result: GeminiRecommendation = {
        tagline: clampString(parsed.tagline, 180) || `Discover "${title}" in HD.`,
        whyWatch:
          clampString(parsed.whyWatch, 400) ||
          'A standout pick suited for family viewing and weekend movie nights.',
        mood: clampString(parsed.mood, 40) || 'Crowd Pleaser',
        similarTitles: Array.isArray(parsed.similarTitles)
          ? parsed.similarTitles
              .map((t) => clampString(t, 90))
              .filter(Boolean)
              .slice(0, 4)
          : [],
      };

      res.json(result);
    } catch (err) {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      const safeStatus = status >= 400 && status < 600 ? status : 502;
      const message =
        safeStatus === 429
          ? 'Smart picks quota reached. Please try again shortly.'
          : 'Could not generate smart picks right now. Please try again.';
      res.status(safeStatus).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SJ Movie Box server listening on http://localhost:${PORT}`);
  });
}

void startServer();
