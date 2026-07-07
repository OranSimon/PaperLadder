export type Result<TValue, TError = Error> =
  | { ok: true; value: TValue }
  | { ok: false; error: TError };

export function ok<TValue>(value: TValue): Result<TValue> {
  return { ok: true, value };
}

export function err<TError extends Error>(error: TError): Result<never, TError> {
  return { ok: false, error };
}
