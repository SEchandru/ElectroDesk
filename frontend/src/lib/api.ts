export const API_BASE = import.meta.env.VITE_API_URL || "";

export function getToken(): string | null {
  return localStorage.getItem("electrodesk_token");
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem("electrodesk_token", token);
  } else {
    localStorage.removeItem("electrodesk_token");
  }
}

function formatErrorDetail(detail: any, fallback: string): string {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const parts = detail.map((item) => {
      if (typeof item === "string") return item;
      const loc = Array.isArray(item?.loc)
        ? item.loc.filter((x: any) => x !== "body").join(".")
        : "";
      const m = item?.msg || JSON.stringify(item);
      return loc ? `${loc}: ${m}` : m;
    });
    return parts.join("; ") || fallback;
  }
  if (typeof detail === "object") {
    return detail.message || detail.msg || JSON.stringify(detail);
  }
  return String(detail);
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      "Cannot reach ElectroDesk backend API. Ensure the backend server is running or VITE_API_URL is configured."
    );
  }

  const contentType = res.headers.get("content-type") || "";

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    if (contentType.includes("application/json")) {
      try {
        const errData = await res.json();
        msg = formatErrorDetail(errData.detail ?? errData.message, msg);
      } catch {
        // fallback to status code message
      }
    } else {
      const txt = await res.text();
      if (txt && (contentType.includes("text/html") || txt.trimStart().startsWith("<"))) {
        msg = `Backend API returned HTML (${res.status}). Check that the backend API route (/api) or VITE_API_URL is deployed.`;
      } else if (res.status === 413) {
        msg =
          "Uploaded file exceeds the serverless HTTP payload limit (4.5 MB on Vercel). Try compacting the PDF or using client-side text extraction.";
      } else if (res.status === 405) {
        msg = "API route returned 405 (Method Not Allowed). Ensure Vercel Root Directory is repo root '.' (not 'frontend') so /api/index.js runs, or set VITE_API_URL.";
      } else if (txt) {
        msg = txt.slice(0, 220);
      }
    }
    throw new Error(msg);
  }

  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }
  const textBody = await res.text();
  if (contentType.includes("text/html") || textBody.trimStart().startsWith("<")) {
    throw new Error(
      "Backend API returned HTML instead of JSON. Configure the /api backend or VITE_API_URL."
    );
  }
  return textBody as unknown as T;
}

export async function downloadBlob(
  path: string,
  filename: string,
  options: RequestInit = {}
): Promise<void> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const err = await res.json();
      msg = formatErrorDetail(err.detail ?? err.message, msg);
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
