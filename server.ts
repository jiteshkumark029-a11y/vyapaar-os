import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Server-side Gemini parser for Voice Khata (Hindi, Hinglish, and English)
app.post('/api/voice-khata/parse', async (req, res) => {
  try {
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const language = req.body?.language === 'hi' ? 'hi' : 'en';
    const customerNames = Array.isArray(req.body?.customerNames)
      ? req.body.customerNames.filter((n: unknown): n is string => typeof n === 'string').slice(0, 50)
      : [];

    if (!transcript || transcript.length > 500) {
      res.status(400).json({ error: 'Invalid transcript length (1-500 characters required).' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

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
      contents: `Parse this Indian shopkeeper voice transaction into structured JSON.
Transcript (${language}): "${transcript}"
Known customers: ${customerNames.length > 0 ? customerNames.join(', ') : 'None yet'}

Rules:
- transactionType must be one of: "udhaar_given" (credit/udhaar given to customer, e.g., "Ramesh ko 500 rupaye ka udhaar diya"), "payment_received" (customer paid back/jama kiya, e.g., "Suresh ne 1200 jama kiye"), "cash_sale" (direct cash/UPI sale), or "expense" (shop expense like tea, electricity, rent, transport).
- Extract the numeric amount in INR.
- Extract partyName (customer name or expense title). If it closely matches a known customer, prefer the known customer spelling.
- Extract paymentMethod: "credit" for udhaar_given, otherwise "cash", "upi", "card", or "bank_transfer" (default "cash").
- Provide a clean short note and confidence between 0 and 1.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transactionType: {
              type: Type.STRING,
              description: 'One of udhaar_given, payment_received, cash_sale, expense',
            },
            partyName: {
              type: Type.STRING,
              description: 'Customer name or expense title',
            },
            amount: {
              type: Type.NUMBER,
              description: 'Numeric amount in INR',
            },
            paymentMethod: {
              type: Type.STRING,
              description: 'One of cash, upi, card, bank_transfer, credit',
            },
            notes: {
              type: Type.STRING,
              description: 'Short description of the entry',
            },
            confidence: {
              type: Type.NUMBER,
              description: 'Confidence score from 0 to 1',
            },
          },
          required: ['transactionType', 'partyName', 'amount', 'paymentMethod', 'notes', 'confidence'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    res.json({ parsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to parse voice transaction';
    res.status(500).json({ error: message });
  }
});

const NOOP_VITE_CLIENT_JS = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export const ErrorOverlay = typeof HTMLElement !== 'undefined' ? class ErrorOverlay extends HTMLElement {} : class ErrorOverlay {};
`;

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(NOOP_VITE_CLIENT_JS);
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build files not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VyaparOS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
