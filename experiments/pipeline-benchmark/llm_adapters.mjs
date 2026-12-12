/**
 * 모델 비종속(Model-Agnostic) 실제 LLM 호출 어댑터.
 * 지원 프로바이더:
 *   1) anthropic      — Anthropic Messages API (claude-haiku-4-5-20251001, claude-sonnet-4-6, claude-sonnet-5-5, claude-fable-5-2 등)
 *   2) openai-compat  — OpenAI 호환 Chat Completions API (로컬 Ollama Qwen3 8B, home-pc, OpenAI 등)
 *   3) gemini         — Google Gemini generateContent REST API (gemini-2.5-flash-lite 등)
 *
 * 보안 원칙: API 키는 런타임 메모리에서만 사용하며 콘솔·로그·결과 파일에 절대 출력하지 않는다.
 */

import fs from 'node:fs';

// 공개 API 기준 참고 단가 (USD / 1M tokens).
// 로컬 모델(qwen3 등)은 API 호출 비용 0(전기료·장비 감가 별도)으로 표기.
export const MODEL_PRICING_PER_MTOK = {
  'claude-haiku-4-5-20251001': { input: 1.0, output: 5.0, note: 'Anthropic Haiku 4.5 published list rate' },
  'claude-haiku-5-5': { input: 1.0, output: 5.0, note: 'Anthropic Haiku 5.5 estimated list rate' },
  'claude-sonnet-4-6': { input: 3.0, output: 15.0, note: 'Anthropic Sonnet 4.6 published list rate' },
  'claude-sonnet-5-5': { input: 3.0, output: 15.0, note: 'Anthropic Sonnet 5.5 estimated list rate' },
  'claude-opus-4-6': { input: 5.0, output: 25.0, note: 'Anthropic Opus 4.6 published list rate' },
  'claude-opus-5-5': { input: 5.0, output: 25.0, note: 'Anthropic Opus 5.5 estimated list rate' },
  'claude-fable-5-2': { input: 5.0, output: 25.0, note: 'Anthropic Fable 5.2 estimated list rate' },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4, note: 'Google Gemini Flash-Lite published list rate' },
  'qwen3:8b': { input: 0.0, output: 0.0, note: 'Local Ollama API fee $0 (hardware/electricity excluded)' },
};

export function estimateCostUsd(model, inputTokens = 0, outputTokens = 0) {
  const pricing = MODEL_PRICING_PER_MTOK[model];
  if (!pricing) return 0;
  return (inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output;
}

export function loadApiKey({ provider, keyFile }) {
  if (provider === 'anthropic') {
    if (process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim()) {
      return process.env.ANTHROPIC_API_KEY.trim();
    }
    if (keyFile && fs.existsSync(keyFile)) {
      const firstLine = fs.readFileSync(keyFile, 'utf8').trim().split(/\r?\n/)[0].trim();
      if (firstLine) return firstLine;
    }
    throw new Error('Anthropic API 키를 찾을 수 없습니다(ANTHROPIC_API_KEY 또는 --key-file 필요).');
  }
  if (provider === 'gemini') {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
      return process.env.GEMINI_API_KEY.trim();
    }
    throw new Error('GEMINI_API_KEY 환경변수가 필요합니다.');
  }
  // openai-compat (Ollama 로컬 등)는 API 키가 선택 사항
  return process.env.OPENAI_API_KEY?.trim() || '';
}

export function extractJsonObject(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  let cleaned = rawText.trim();
  // Strip <think>...</think> blocks if local reasoning models (e.g., Qwen3) emit them
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // Strip markdown code fences
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callLlm({
  provider,
  model,
  endpointUrl,
  apiKey,
  systemPrompt,
  userPrompt,
  temperature = 0,
  maxTokens = 700,
  timeoutMs = 45000,
  maxHttpRetries = 3,
}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= maxHttpRetries; attempt++) {
    const start = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let result;
      if (provider === 'anthropic') {
        const url = endpointUrl || 'https://api.anthropic.com/v1/messages';
        const isV5Series = /^claude-(fable|opus|sonnet|haiku)-5/.test(model);
        const supportsTemperature = !isV5Series;
        const reqBody = {
          model,
          max_tokens: isV5Series ? Math.max(maxTokens, 2048) : maxTokens,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        };
        if (supportsTemperature && typeof temperature === 'number') {
          reqBody.temperature = temperature;
        }
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify(reqBody),
        });
        const bodyText = await res.text();
        if (res.status === 429 || res.status >= 500) {
          throw Object.assign(new Error(`Anthropic HTTP ${res.status}`), { retryable: true, status: res.status });
        }
        if (!res.ok) {
          throw new Error(`Anthropic HTTP ${res.status}: ${bodyText.slice(0, 240)}`);
        }
        const data = JSON.parse(bodyText);
        const text = (data.content || [])
          .filter((b) => b.type === 'text')
          .map((b) => b.text)
          .join('\n');
        const inputTokens = data.usage?.input_tokens ?? 0;
        const outputTokens = data.usage?.output_tokens ?? 0;
        const durationMs = Math.round(performance.now() - start);
        result = {
          provider,
          model,
          text,
          inputTokens,
          outputTokens,
          durationMs,
          costUsd: estimateCostUsd(model, inputTokens, outputTokens),
          stopReason: data.stop_reason ?? null,
        };
      } else if (provider === 'openai-compat') {
        const url = endpointUrl || 'http://127.0.0.1:11434/v1/chat/completions';
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });
        const bodyText = await res.text();
        if (res.status === 429 || res.status >= 500) {
          throw Object.assign(new Error(`OpenAI-compat HTTP ${res.status}`), { retryable: true, status: res.status });
        }
        if (!res.ok) {
          throw new Error(`OpenAI-compat HTTP ${res.status}: ${bodyText.slice(0, 240)}`);
        }
        const data = JSON.parse(bodyText);
        const text = data.choices?.[0]?.message?.content ?? '';
        const inputTokens = data.usage?.prompt_tokens ?? 0;
        const outputTokens = data.usage?.completion_tokens ?? 0;
        const durationMs = Math.round(performance.now() - start);
        result = {
          provider,
          model,
          text,
          inputTokens,
          outputTokens,
          durationMs,
          costUsd: estimateCostUsd(model, inputTokens, outputTokens),
          stopReason: data.choices?.[0]?.finish_reason ?? null,
        };
      } else if (provider === 'gemini') {
        const baseUrl =
          endpointUrl ||
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const sep = baseUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${baseUrl}${sep}key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature, maxOutputTokens: maxTokens },
          }),
        });
        const bodyText = await res.text();
        if (res.status === 429 || res.status >= 500) {
          throw Object.assign(new Error(`Gemini HTTP ${res.status}`), { retryable: true, status: res.status });
        }
        if (!res.ok) {
          throw new Error(`Gemini HTTP ${res.status}: ${bodyText.slice(0, 240)}`);
        }
        const data = JSON.parse(bodyText);
        const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n');
        const inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
        const outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
        const durationMs = Math.round(performance.now() - start);
        result = {
          provider,
          model,
          text,
          inputTokens,
          outputTokens,
          durationMs,
          costUsd: estimateCostUsd(model, inputTokens, outputTokens),
          stopReason: data.candidates?.[0]?.finishReason ?? null,
        };
      } else {
        throw new Error(`지원하지 않는 프로바이더입니다: ${provider}`);
      }

      clearTimeout(timer);
      return result;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      const isTimeout = err.name === 'AbortError';
      if ((err.retryable || isTimeout) && attempt < maxHttpRetries) {
        const backoff = Math.min(8000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 400);
        await sleep(backoff);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
