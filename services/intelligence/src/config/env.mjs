function boundedInteger(name, defaultValue, min, max) {
  const value = Number(process.env[name] ?? defaultValue);
  return Number.isInteger(value) && value >= min && value <= max ? value : defaultValue;
}

export const config = {
  port: Number(process.env.PORT ?? 3100),
  host: process.env.HOST ?? '127.0.0.1',
  searxngUrl: process.env.SEARXNG_URL ?? 'http://localhost:8080',
  ollamaUrl: process.env.OLLAMA_URL ?? 'http://localhost:11434',
  ollamaModel: process.env.OLLAMA_MODEL ?? 'qwen3.5:9b',
  fundingMaxDocuments: boundedInteger('FUNDING_MAX_SOURCES', 16, 9, 24),
  fundingFetchTimeoutMs: boundedInteger('FUNDING_FETCH_TIMEOUT_MS', 15_000, 1000, 30_000),
  fundingMaxDownloadBytes: boundedInteger('FUNDING_MAX_DOWNLOAD_BYTES', 6_000_000, 1024, 12_000_000),
  fundingMaxRedirects: boundedInteger('FUNDING_MAX_REDIRECTS', 3, 0, 5),
  fundingMaxRunMs: boundedInteger('FUNDING_MAX_RUN_MS', 180_000, 15_000, 1_800_000),
  fundingOllamaTimeoutMs: boundedInteger('FUNDING_OLLAMA_TIMEOUT_MS', 90_000, 5_000, 300_000),
  fundingOllamaContextTokens: boundedInteger('FUNDING_OLLAMA_CONTEXT_TOKENS', 16_384, 8_192, 16_384),
};
