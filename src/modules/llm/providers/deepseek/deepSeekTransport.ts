export type DeepSeekTransport = (url: string, init: RequestInit) => Promise<Response>;

export const defaultDeepSeekTransport: DeepSeekTransport = (url, init) => {
  if (typeof window !== "undefined") {
    return Promise.reject(new Error("DeepSeek transport is server-only."));
  }
  return fetch(url, init);
};
