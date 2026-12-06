export interface CachedRagChunk {
  page_number: number;
  section_title: string;
  content: string;
}

const CACHE_KEY = "electrodesk_datasheets_cache_v1";

export function getCachedDatasheets(): any[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedDatasheet(ds: any): void {
  if (!ds || !ds.id) return;
  try {
    const prev = getCachedDatasheets().filter(
      (item) => item.id !== ds.id && item.original_filename !== ds.original_filename
    );
    const trimmed = {
      ...ds,
      rag_chunks: Array.isArray(ds.rag_chunks) ? ds.rag_chunks.slice(0, 80) : [],
    };
    const next = [trimmed, ...prev].slice(0, 5);
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota limits
  }
}

export function removeCachedDatasheet(id: number): void {
  try {
    const next = getCachedDatasheets().filter((item) => item.id !== id);
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function findCachedDatasheet(id: number | null): any | null {
  if (!id) return null;
  return getCachedDatasheets().find((item) => Number(item.id) === Number(id)) || null;
}
