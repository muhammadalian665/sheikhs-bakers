import type { ExecutionContext } from '@nestjs/common';

/** Minimal ExecutionContext for guard unit tests. */
export function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}
