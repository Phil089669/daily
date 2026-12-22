/**
 * Single exchangeable gate for every AI action.
 *
 * Today the check runs locally on this device (see aiPlans.js). Later, real
 * payment can replace only this module with a server call. Keep the contract:
 *   authorizeAiAction(quota, { now, cost }) ->
 *     Promise<{ allowed, reason, cost, quota, summary }>
 *   refundAiAction(quota, { now, month, cost }) -> Promise<quota>
 */
import { authorizeLocalAiAction, refundLocalAiAction } from './aiPlans.js';

export async function authorizeAiAction(quota, options = {}) {
  return authorizeLocalAiAction(quota, options);
}

export async function refundAiAction(quota, options = {}) {
  return refundLocalAiAction(quota, options);
}

/**
 * Serializes reserve/refund operations against one quota value. Two quick
 * clicks therefore cannot share a single reservation. The gate functions above
 * stay stateless so a later server implementation can replace them unchanged.
 */
export function createAiQuotaQueue(initialQuota) {
  let current = initialQuota;
  let chain = Promise.resolve();
  const enqueue = (operation) => {
    const result = chain.then(operation);
    chain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
  return {
    getQuota: () => current,
    setQuota: (next) => {
      current = next;
    },
    reserve(kind, now = new Date()) {
      return enqueue(async () => {
        const decision = await authorizeAiAction(current, { now, kind });
        if (!decision.allowed) {
          const error = new Error('quota_exhausted');
          error.code = 'quota_exhausted';
          error.decision = decision;
          throw error;
        }
        current = decision.quota;
        return decision;
      });
    },
    release(reserved, now = new Date()) {
      return enqueue(async () => {
        const refunded = await refundAiAction(current, {
          now,
          month: reserved?.month,
        });
        current = refunded;
        return refunded;
      });
    },
  };
}
