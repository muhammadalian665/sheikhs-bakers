/** True when Prisma rejected a write because of a unique constraint (P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

/** True when a CHECK constraint rejected the write (Postgres 23514). */
export function isCheckViolation(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return text.includes('23514') || text.includes('violates check constraint');
}
