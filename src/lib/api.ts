// Cliente API global
// Usa una variable de entorno pública para definir la URL base en cliente y servidor.
export const API_BASE_URL = import.meta.env.PUBLIC_API_BASE_URL || 'https://ghibliapi.vercel.app';

export type Query = Record<string, string | number | boolean | undefined | null>;

export function buildUrl(path: string, query?: Query) {
  const base = API_BASE_URL.replace(/\/$/, '');
  const cleanPath = path.replace(/^\//, '');
  const url = new URL(`${base}/${cleanPath}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

export async function apiGet<T = unknown>(path: string, query?: Query, init?: RequestInit): Promise<T> {
  const url = buildUrl(path, query);
  const res = await fetch(url, { ...init, method: 'GET' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Utilidades genéricas para consumir URLs absolutas y normalizar a arreglo
// ---------------------------------------------------------------------------

/**
 * Asegura que el valor sea un arreglo. Si es null/undefined -> [], si es
 * un objeto/primitivo -> [valor]. Si detecta una propiedad con lista común
 * (data, results, items, list, people, films, characters), retorna esa lista.
 */
export function ensureArray<T = unknown>(input: unknown): T[] {
  if (Array.isArray(input)) return input as T[];
  if (input == null) return [] as T[];
  if (typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    for (const key of ['data', 'results', 'items', 'list', 'people', 'films', 'characters']) {
      const v = obj[key];
      if (Array.isArray(v)) return v as T[];
    }
  }
  return [input as T];
}

/** Fetch sin base ni path helpers: consume una URL absoluta y parsea JSON. */
export async function fetchJson<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, method: init?.method ?? 'GET' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/**
 * Dada una URL absoluta, obtiene el JSON y lo devuelve siempre como arreglo.
 * Ejemplo:
 *   const arr = await fetchUrlAsArray('https://ghibliapi.vercel.app/films/030555b3-4c92-4fce-93fb-e70c3ae3df8b');
 *   // -> [ { id: '0305...', title: '...' } ]
 */
export async function fetchUrlAsArray<T = unknown>(url: string, init?: RequestInit): Promise<T[]> {
  const data = await fetchJson<T | T[] | Record<string, unknown>>(url, init);
  return ensureArray<T>(data);
}
