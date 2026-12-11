import type { ApiConfig } from '../../../platform/config/api-config';
import type { EmbeddingProviderPort } from '../application/rag.ports';

/** Optional embedding client supporting configurable (Beeknoee/custom), OpenAI, or OpenRouter embeddings, with clean FTS fallback. */
export class EnvEmbeddingProvider implements EmbeddingProviderPort {
  private readonly apiKey: string | null;
  private readonly endpoint: string;
  private readonly model: string;

  constructor(config?: Partial<ApiConfig>) {
    const read = <K extends keyof ApiConfig>(key: K): string =>
      String(config ? (config[key] ?? '') : (process.env[key] ?? '')).trim();

    const customUrl = read('API_EMBEDDING_URL');
    const customModel = read('API_EMBEDDING_MODEL');
    const beeknoeeKey = read('BEEKNOEE_API_KEY');
    const openAiKey = read('OPENAI_API_KEY');
    const openRouterKey = read('OPENROUTER_API_KEY');

    if (customUrl && (beeknoeeKey || openAiKey || openRouterKey)) {
      this.apiKey = beeknoeeKey || openAiKey || openRouterKey;
      this.endpoint = customUrl;
      this.model = customModel || 'text-embedding-3-small';
    } else if (openAiKey) {
      this.apiKey = openAiKey;
      this.endpoint = 'https://api.openai.com/v1/embeddings';
      this.model = customModel || 'text-embedding-3-small';
    } else if (openRouterKey) {
      this.apiKey = openRouterKey;
      this.endpoint = 'https://openrouter.ai/api/v1/embeddings';
      this.model = customModel || 'openai/text-embedding-3-small';
    } else {
      this.apiKey = null;
      this.endpoint = '';
      this.model = '';
    }
  }

  async embed(texts: readonly string[]): Promise<Array<number[] | null>> {
    if (!this.apiKey || texts.length === 0) {
      return texts.map(() => null);
    }
    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({ model: this.model, input: texts, dimensions: 1536 }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) return texts.map(() => null);
      const payload = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
      return texts.map((_, index) => {
        const vector = payload.data?.[index]?.embedding;
        return Array.isArray(vector) && vector.length === 1536 ? vector : null;
      });
    } catch {
      return texts.map(() => null);
    }
  }
}
