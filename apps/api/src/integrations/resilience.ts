export interface ResilienceOptions {
  timeoutMs?: number;
  maxRetries?: number;
}

export async function withTimeoutAndRetry<T>(
  operationName: string,
  fn: () => Promise<T>,
  options: ResilienceOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 3000;
  const maxRetries = options.maxRetries ?? 2;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_resolve, reject) =>
          setTimeout(() => reject(new Error(`${operationName} timed out after ${timeoutMs}ms`)), timeoutMs),
        ),
      ]);
      return result;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`${operationName} failed`);
}
