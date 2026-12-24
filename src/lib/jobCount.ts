import type { TaskStatus } from '../types';

/** How many jobs there are and how many are done. A cancelled job is no longer part of the work. */
export function jobCount(jobs: Array<{ status: TaskStatus }>): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const job of jobs) {
    if (job.status === 'cancelled') continue;
    total += 1;
    if (job.status === 'completed') done += 1;
  }
  return { done, total };
}
