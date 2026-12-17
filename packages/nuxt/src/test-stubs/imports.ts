// `#imports` in the tests: the runtime config that a test sets.

let runtimeConfig: Record<string, unknown> = {};

export function setRuntimeConfig(config: Record<string, unknown>): void {
  runtimeConfig = config;
}

export function useRuntimeConfig(): Record<string, unknown> {
  return runtimeConfig;
}
