import { useEffect, useRef, useState } from 'react';
import { createAiQuotaQueue } from '../../../src/lib/aiActionGate.js';
import { normalizeAiQuota, quotaSummary } from '../../../src/lib/aiPlans.js';
import { IS_PUBLIC_APP } from '../../../src/lib/appVariant.js';
import { SourceApiError } from '../../../src/lib/sourcesApi.js';

/**
 * Owns the AI quota queue, the monthly quota refresh and the single place
 * where every public AI action is counted. Replay, reuse, share and manual
 * work never pass through here and therefore cost nothing.
 */
export function useAiQuotaActions(state, setState, mutate) {
  const quotaQueueRef = useRef(null);
  if (!quotaQueueRef.current) quotaQueueRef.current = createAiQuotaQueue(state.aiQuota);
  const [quotaTick, setQuotaTick] = useState(() => Date.now());

  useEffect(() => {
    quotaQueueRef.current?.setQuota(state.aiQuota);
  }, [state.aiQuota]);

  useEffect(() => {
    if (!IS_PUBLIC_APP) return undefined;
    const refreshQuota = () => {
      setQuotaTick(Date.now());
      setState((previous) => {
        const next = normalizeAiQuota(previous.aiQuota);
        const current = previous.aiQuota;
        if (
          current &&
          current.planId === next.planId &&
          current.month === next.month &&
          current.used === next.used
        ) {
          return previous;
        }
        quotaQueueRef.current?.setQuota(next);
        return { ...previous, aiQuota: next };
      });
    };
    const timer = window.setInterval(refreshQuota, 60000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshQuota();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const quota = quotaSummary(state.aiQuota, new Date(quotaTick));

  /** Single place where every public AI action is counted. */
  const runAiAction = async (kind, task) => {
    if (!IS_PUBLIC_APP) return task();
    const queue = quotaQueueRef.current;
    let decision;
    try {
      decision = await queue.reserve(kind, new Date());
    } catch (error) {
      if (error?.code === 'quota_exhausted' && error.decision) {
        throw new SourceApiError(
          `Für diesen Monat sind keine KI-Aktionen mehr übrig. Neue Aktionen gibt es ab ${error.decision.summary.resetLabel}.`,
          'quota_exhausted',
          { quota: error.decision.summary },
        );
      }
      throw error;
    }
    const reserved = decision.quota;
    mutate({ aiQuota: reserved });
    try {
      return await task();
    } catch (error) {
      const refunded = await queue.release(reserved, new Date());
      mutate({ aiQuota: refunded });
      throw error;
    }
  };

  /** Reserves one AI action before the exam clock starts, so grading cannot run out mid-exam. */
  const reserveAiAction = async (kind) => {
    if (!IS_PUBLIC_APP) return null;
    const queue = quotaQueueRef.current;
    let decision;
    try {
      decision = await queue.reserve(kind, new Date());
    } catch (error) {
      if (error?.code === 'quota_exhausted' && error.decision) {
        throw new SourceApiError(
          `Für diesen Monat sind keine KI-Aktionen mehr übrig. Neue Aktionen gibt es ab ${error.decision.summary.resetLabel}.`,
          'quota_exhausted',
          { quota: error.decision.summary },
        );
      }
      throw error;
    }
    mutate({ aiQuota: decision.quota });
    return { month: decision.quota.month, kind };
  };

  const releaseAiAction = async (reserved) => {
    if (!IS_PUBLIC_APP || !reserved) return;
    const refunded = await quotaQueueRef.current.release(reserved, new Date());
    mutate({ aiQuota: refunded });
  };

  const runReservedAiAction = async (reserved, task) => {
    void reserved;
    return task();
  };

  return { quota, runAiAction, reserveAiAction, releaseAiAction, runReservedAiAction };
}
