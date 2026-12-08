import { basePath } from "@/lib/api-url";
export async function gameRequest<T>(
  path: string,
  body?: unknown,
  token?: string,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(basePath(path), {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { "x-player-token": token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw new GameRequestError(
      result?.error || "Chưa kết nối được, hãy thử lại.",
      result?.code,
    );
  return result as T;
}
export class GameRequestError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
