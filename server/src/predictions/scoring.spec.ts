import { bucketFor, isBucket, pointsFor } from './scoring';

describe('prediction scoring', () => {
  it('maps over runs to buckets', () => {
    expect(bucketFor(0)).toBe('0-5');
    expect(bucketFor(5)).toBe('0-5');
    expect(bucketFor(6)).toBe('6-10');
    expect(bucketFor(10)).toBe('6-10');
    expect(bucketFor(11)).toBe('11+');
  });

  it('gives 10 for the right bucket, 3 for the next one, 0 otherwise', () => {
    expect(pointsFor('6-10', 8)).toBe(10);
    expect(pointsFor('0-5', 8)).toBe(3);
    expect(pointsFor('11+', 8)).toBe(3);
    expect(pointsFor('0-5', 14)).toBe(0);
  });

  it('validates bucket strings', () => {
    expect(isBucket('11+')).toBe(true);
    expect(isBucket('7')).toBe(false);
  });
});
