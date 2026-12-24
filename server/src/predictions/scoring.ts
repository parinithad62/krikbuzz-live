// Pure prediction rules, unit tested.
export const BUCKETS = ['0-5', '6-10', '11+'] as const;
export type Bucket = (typeof BUCKETS)[number];

export function isBucket(value: unknown): value is Bucket {
  return (
    typeof value === 'string' && (BUCKETS as readonly string[]).includes(value)
  );
}

export function bucketFor(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

// 10 points for the right bucket, 3 for the bucket next to it, 0 otherwise.
export function pointsFor(predicted: Bucket, actualRuns: number): number {
  const diff = Math.abs(
    BUCKETS.indexOf(predicted) - BUCKETS.indexOf(bucketFor(actualRuns)),
  );
  return diff === 0 ? 10 : diff === 1 ? 3 : 0;
}
