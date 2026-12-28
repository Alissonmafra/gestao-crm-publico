export class RequestTimeoutError extends Error {
  constructor(message = 'A solicitação demorou mais que o esperado.') {
    super(message);
    this.name = 'RequestTimeoutError';
  }
}

export async function withTimeout<T>(
  request: PromiseLike<T>,
  timeoutMs = 10_000,
  message?: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RequestTimeoutError(message)), timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve(request), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Retries the request when it times out (e.g. backend still waking up).
export async function withTimeoutRetry<T>(
  makeRequest: () => PromiseLike<T>,
  timeoutMs = 20_000,
  message?: string,
  attempts = 2,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await withTimeout(makeRequest(), timeoutMs, message);
    } catch (error) {
      lastError = error;
      if (!(error instanceof RequestTimeoutError)) throw error;
    }
  }
  throw lastError;
}