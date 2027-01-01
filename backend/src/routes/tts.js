import { Hono } from 'hono';

export const ttsRoutes = new Hono();

const TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const MAX_TEXT_LEN = 180;

// In-memory LRU cap inside the Worker isolate (extra fast cache even before Edge Cache)
const memCache = new Map();
const MAX_MEM_ENTRIES = 60;

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps raw signed 16-bit little-endian mono PCM into a standard 44-byte WAV container
 * so every browser (Chrome, Edge, Safari, Firefox, mobile) plays it natively!
 */
function pcm16ToWav(pcmBytes, sampleRate = 24000, channels = 1) {
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) wav[off + i] = str.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // Audio format = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);
  return wav;
}

ttsRoutes.get('/tts', async (c) => {
  const apiKey = c.env?.GEMINI_API_KEY;
  if (!apiKey) {
    return c.json({ ok: false, fallback: true, reason: 'TTS_KEY_MISSING' }, 204);
  }

  const rawText = String(c.req.query('text') || '').replace(/\s+/g, ' ').trim();
  if (!rawText || rawText.length > MAX_TEXT_LEN) {
    return c.json({ ok: false, reason: 'INVALID_TEXT' }, 400);
  }

  const voiceName = String(c.req.query('voice') || 'Kore').replace(/[^A-Za-z]/g, '') || 'Kore';
  const cacheKey = `${voiceName}:${rawText.toLowerCase()}`;

  // 1. Fast isolate memory cache
  if (memCache.has(cacheKey)) {
    return new Response(memCache.get(cacheKey), {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'public, max-age=86400',
        'X-TTS-Source': 'gemini-mem-cache',
      },
    });
  }

  // 2. Cloudflare Edge Cache (zero extra API cost on repeated calls!)
  const edgeCache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheReq = new Request(c.req.url, { method: 'GET' });
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit) return hit;
    } catch {
      // ignore cache lookup errors
    }
  }

  const prompt = `Say this naturally, warmly, and clearly like a real composed female Indian cricket auctioneer talking to team owners in a hall (no robotic tone, slight natural pause): ${rawText}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(7000),
      }
    );

    if (!res.ok) {
      return c.body(null, 204);
    }

    const data = await res.json();
    const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const b64 = inline?.data;
    if (!b64) {
      return c.body(null, 204);
    }

    const mime = inline.mimeType || 'audio/L16;rate=24000';
    const rateMatch = mime.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;

    const rawBytes = base64ToBytes(b64);
    const audioBytes = mime.includes('wav') ? rawBytes : pcm16ToWav(rawBytes, sampleRate, 1);

    // Save in memory LRU
    if (memCache.size >= MAX_MEM_ENTRIES) {
      const oldestKey = memCache.keys().next().value;
      memCache.delete(oldestKey);
    }
    memCache.set(cacheKey, audioBytes);

    const response = new Response(audioBytes, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'public, max-age=86400',
        'X-TTS-Source': 'gemini-tts',
      },
    });

    if (edgeCache && c.executionCtx?.waitUntil) {
      c.executionCtx.waitUntil(edgeCache.put(cacheReq, response.clone()));
    }

    return response;
  } catch {
    return c.body(null, 204);
  }
});
