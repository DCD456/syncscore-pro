import type {
  UploadResponse, AnalyzeRequest, AnalyzeResponse,
  GenerateRequest, GenerateResponse, JobStatus,
} from '@syncscore/shared';

const BASE = import.meta.env.VITE_API_URL || '';

async function apiFetch<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    ...opts,
    headers: {
      ...opts?.headers,
      ...(opts?.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `API error ${res.status}`);
  }
  return res.json();
}

export async function uploadVideo(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<UploadResponse>('/api/upload', { method: 'POST', body: form });
}

export async function startAnalysis(assetId: string, opts?: AnalyzeRequest): Promise<AnalyzeResponse> {
  return apiFetch<AnalyzeResponse>(`/api/analyze/${assetId}`, {
    method: 'POST',
    body: JSON.stringify(opts || {}),
  });
}

export async function startGeneration(assetId: string, opts?: GenerateRequest): Promise<GenerateResponse> {
  return apiFetch<GenerateResponse>(`/api/generate/${assetId}`, {
    method: 'POST',
    body: JSON.stringify(opts || {}),
  });
}

export async function getJobStatus(jobId: string): Promise<JobStatus> {
  return apiFetch<JobStatus>(`/api/status/${jobId}`);
}

export async function getAssetInfo(assetId: string): Promise<any> {
  return apiFetch(`/api/asset/${assetId}`);
}

export function getVideoUrl(assetId: string): string {
  return `${BASE}/api/asset/${assetId}/video`;
}

export function getAudioUrl(assetId: string, variantId: string, format: 'wav' | 'mp3' = 'mp3'): string {
  return `${BASE}/api/audio/${assetId}/${variantId}?format=${format}`;
}

export function getCueMapUrl(assetId: string, variantId: string): string {
  return `${BASE}/api/cuemap/${assetId}/${variantId}`;
}
