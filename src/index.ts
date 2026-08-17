export interface VerifyResult {
  submissionId: string;
  authentic: boolean;
  confidence: number;
  manipulationType: string | null;
}

export class TruvaneError extends Error {}

export class TruvaneAuthError extends TruvaneError {}

export class TruvaneRateLimitError extends TruvaneError {}

export class TruvaneValidationError extends TruvaneError {}

export class TruvaneAPIError extends TruvaneError {
  statusCode?: number;
  constructor(message: string, statusCode?: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

const DEFAULT_BASE_URL = "https://xmqhzmzs57.execute-api.us-east-1.amazonaws.com/prod";

export interface TruvaneClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface VerifyOptions {
  /** Buffer, Blob, or a path to a file on disk. Provide exactly one of image/imageUrl. */
  image?: Buffer | Blob | string;
  /** A public HTTPS URL. Provide exactly one of image/imageUrl. */
  imageUrl?: string;
  filename?: string;
}

export class TruvaneClient {
  private apiKey: string;
  private baseUrl: string;
  private timeoutMs: number;

  constructor(options: TruvaneClientOptions = {}) {
    const apiKey = options.apiKey ?? process.env.TRUVANE_API_KEY;
    if (!apiKey) {
      throw new Error("apiKey is required (pass explicitly or set TRUVANE_API_KEY)");
    }
    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  /** Submit a photo for authenticity verification. */
  async verify(options: VerifyOptions): Promise<VerifyResult> {
    const { image, imageUrl, filename = "image.jpg" } = options;
    if ((image == null) === (imageUrl == null)) {
      throw new Error("provide exactly one of image or imageUrl");
    }

    const form = new FormData();
    if (imageUrl != null) {
      form.append("image_url", imageUrl);
    } else {
      form.append("image", await toBlob(image as Buffer | Blob | string), filename);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api/v1/verify`, {
        method: "POST",
        headers: { "X-API-Key": this.apiKey },
        body: form,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      await raiseForStatus(response);
    }

    const data = await response.json();
    return {
      submissionId: data.submission_id,
      authentic: data.authentic,
      confidence: data.confidence,
      manipulationType: data.manipulation_type ?? null,
    };
  }
}

async function toBlob(image: Buffer | Blob | string): Promise<Blob> {
  if (typeof image === "string") {
    const { readFile } = await import("node:fs/promises");
    const buf = await readFile(image);
    return new Blob([new Uint8Array(buf)]);
  }
  if (image instanceof Blob) {
    return image;
  }
  return new Blob([new Uint8Array(image)]);
}

async function raiseForStatus(response: Response): Promise<never> {
  let detail: string;
  try {
    const body = await response.json();
    detail = body.detail ?? body.message ?? JSON.stringify(body);
  } catch {
    detail = await response.text();
  }
  // 401: our app rejected the key. 403: API Gateway rejected it before the
  // request ever reached the app (missing, unrecognized, or disabled key).
  // Both mean the same thing to an SDK consumer.
  if (response.status === 401 || response.status === 403) throw new TruvaneAuthError(detail);
  if (response.status === 429) throw new TruvaneRateLimitError(detail);
  if (response.status === 413 || response.status === 422) throw new TruvaneValidationError(detail);
  throw new TruvaneAPIError(detail, response.status);
}
