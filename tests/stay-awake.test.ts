import { expect, test, vi } from 'vitest';
import { StayAwake } from '../src/app/stay-awake';

test('asks once when riding starts and lets go once when it stops', async () => {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ release }) as unknown as WakeLockSentinel);
  const awake = new StayAwake({ request });
  awake.update(false);
  expect(request).not.toHaveBeenCalled();
  awake.update(true);
  awake.update(true);
  expect(request).toHaveBeenCalledTimes(1);
  awake.update(false);
  awake.update(false);
  await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
});

test('carries on when the lock is refused or missing', () => {
  const refused = new StayAwake({ request: () => Promise.reject(new Error('no')) });
  const missing = new StayAwake(undefined);
  for (const awake of [refused, missing]) {
    awake.update(true);
    awake.update(false);
  }
});
