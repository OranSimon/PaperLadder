export type Brand<TValue, TBrand extends string> = TValue & { readonly __brand: TBrand };

export function makeId(prefix: string): string {
  const randomPart = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${prefix}_${randomPart}`;
}
