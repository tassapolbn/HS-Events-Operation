/** Callers supply non-deleted, non-archived requests. Without a campus, both are counted. */
export function activeRequestCounts(requests: { department_id: string; status: string; campus?: string }[], campus?: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const request of requests) {
    if (campus && request.campus !== campus) continue;
    // Same rule as requestIsDone in boardScope; kept dependency-free for Node consumers.
    if (request.status === 'completed' || request.status === 'cancelled') continue;
    counts[request.department_id] = (counts[request.department_id] ?? 0) + 1;
  }
  return counts;
}

export function activeRequestTotal(counts: Record<string, number>, departmentId?: string): number {
  return departmentId ? counts[departmentId] ?? 0 : Object.values(counts).reduce((sum, count) => sum + count, 0);
}
