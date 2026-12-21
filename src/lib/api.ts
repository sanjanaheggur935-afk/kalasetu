const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? '' : '');
export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'KalaSetu');
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const isAiRoute = url.startsWith('/api/ai/');
  const timeoutMs = isAiRoute ? 22_000 : 15_000;
  const method = (init.method || 'GET').toUpperCase();
  const canAutoRetry = !isAiRoute && (method === 'GET' || headers.has('X-Idempotency-Key') || url.startsWith('/api/payments/'));

  const attemptFetch = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(`${API_BASE_URL}${url}`, {
        ...init,
        credentials: 'include',
        headers,
        signal: init.signal || controller.signal,
      });
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error(
          'Could not reach the KalaSetu server. Please check your connection and try again.'
        );
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error(
          isAiRoute
            ? 'AI request timed out. Please retry or continue with manual entry.'
            : 'The server took too long to respond. Please try placing the request again.'
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  let res = await attemptFetch();
  if ((res.status === 502 || res.status === 504) && canAutoRetry) {
    await new Promise((r) => setTimeout(r, 800));
    res = await attemptFetch();
  }

  const contentType = res.headers.get('content-type') || '';
  let data: { error?: string } & Record<string, unknown> = {};
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const rawText = await res.text();
    const isHtmlGatewayError =
      res.status === 504 ||
      res.status === 502 ||
      rawText.includes('<!DOCTYPE') ||
      rawText.includes('<html') ||
      rawText.includes('504 Gateway');
    data = {
      error: isHtmlGatewayError
        ? isAiRoute
          ? 'The AI service took too long to respond. Please retry or continue with manual entry.'
          : 'Connection timed out or the server is restarting. Please try again in a moment.'
        : rawText,
    };
  }

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function compressImageFileToDataUrl(file: File, maxDim = 640, quality = 0.74): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
