import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import JSZip from 'jszip';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';
const OWNER_EMAIL = 'blessedkapuya@gmail.com';

function getFirebaseProjectId(): string | null {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
  } catch {
    // Missing or unreadable config
  }
  return null;
}

const SKIP_DIRS = new Set(['node_modules', 'dist', 'dev-dist', '.git']);

function collectProjectFiles(rootDir: string, currentDir: string, zip: JSZip): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.resolve(currentDir, entry.name);
    if (!fullPath.startsWith(rootDir + path.sep)) continue;

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      collectProjectFiles(rootDir, fullPath, zip);
    } else if (entry.isFile()) {
      // Never include local secret files (.env, .env.local, etc.), keep .env.example
      if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
      if (entry.name.endsWith('.zip')) continue;
      const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
      zip.file(`ledger-2027/${relPath}`, fs.readFileSync(fullPath));
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const firebaseProjectId = getFirebaseProjectId();
  const adminApp = firebaseProjectId
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

  app.get('/api/export-zip', async (req, res) => {
    if (!adminApp) {
      res.status(503).json({ error: 'Authentication service is not configured.' });
      return;
    }

    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';

    if (!token) {
      res.status(401).json({ error: 'Sign in required to download project archive.' });
      return;
    }

    try {
      const decoded = await getAuth(adminApp).verifyIdToken(token);
      if (
        decoded.email_verified !== true ||
        decoded.email?.toLowerCase() !== OWNER_EMAIL
      ) {
        res.status(403).json({ error: 'Only the workspace owner can download this archive.' });
        return;
      }

      const zip = new JSZip();
      collectProjectFiles(__dirname, __dirname, zip);
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="ledger-2027-app.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication session.' });
    }
  });

  // Receipt image extraction via Gemini API (server-side only)
  app.post('/api/parse-receipt', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Receipt scanning requires GEMINI_API_KEY configured in Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType, availableCategories } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      availableCategories?: string[];
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Missing receipt image data.' });
      return;
    }

    const allowedMime =
      typeof mimeType === 'string' && /^image\/(png|jpeg|jpg|webp|heic|heif)$/i.test(mimeType)
        ? mimeType
        : 'image/jpeg';

    const categoryHint =
      Array.isArray(availableCategories) && availableCategories.length > 0
        ? `Choose the closest category from this exact list: ${availableCategories.slice(0, 30).join(', ')}.`
        : 'Choose a concise expense category like Groceries, Dining & Coffee, Shopping & Gear, or Utilities & Internet.';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: allowedMime,
                data: imageBase64,
              },
            },
            {
              text:
                'Extract the transaction details from this receipt image. ' +
                'Return the merchant or short description, total amount as a positive number, ' +
                'transaction date in YYYY-MM-DD format (default to 2027-01-15 if unclear or illegible; keep year 2027 if no year is printed), ' +
                'whether it is an expense or income, and suggested category. ' +
                categoryHint +
                ' If distinct line items belong to clearly different categories, optionally suggest up to 5 split rows whose amounts sum to total amount.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              date: { type: Type.STRING },
              type: { type: Type.STRING },
              category: { type: Type.STRING },
              notes: { type: Type.STRING },
              splits: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    amount: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        description?: string;
        amount?: number;
        date?: string;
        type?: string;
        category?: string;
        notes?: string;
        splits?: { category?: string; amount?: number }[];
      };

      res.json({
        description: (parsed.description || 'Scanned Receipt').slice(0, 120),
        amount: Number.isFinite(Number(parsed.amount)) && Number(parsed.amount) > 0 ? Number(parsed.amount) : 0,
        date:
          typeof parsed.date === 'string' && /^202[6-9]-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(parsed.date)
            ? parsed.date
            : '2027-01-15',
        type: parsed.type === 'income' ? 'income' : 'expense',
        category: (parsed.category || 'Other Expense').slice(0, 48),
        notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 300) : '',
        splits: Array.isArray(parsed.splits)
          ? parsed.splits
              .filter((s) => s && typeof s.category === 'string' && Number(s.amount) > 0)
              .slice(0, 5)
              .map((s) => ({
                category: String(s.category).slice(0, 48),
                amount: Math.round(Number(s.amount) * 100) / 100,
              }))
          : [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze receipt image.';
      res.status(502).json({ error: msg });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Ledger 2027 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
