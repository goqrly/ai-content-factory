export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const withRetry = async <T>(task: () => Promise<T>, options: RetryOptions = {}) => {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1200;
  const shouldRetry = options.shouldRetry ?? (() => true);

  let attempt = 0;
  while (true) {
    try {
      return await task();
    } catch (error) {
      attempt += 1;
      if (attempt > retries || !shouldRetry(error)) {
        throw error;
      }

      const jitter = Math.round(Math.random() * 250);
      await wait(baseDelayMs * attempt + jitter);
    }
  }
};
