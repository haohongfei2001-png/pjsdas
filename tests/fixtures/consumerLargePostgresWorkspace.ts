import { createSnapshot } from '../../src/snapshot.js'
import { consumerStopFollowingWorkspace } from './consumerPostgresWorkspace.js'

/** Exactly 2,100 initial business actions. No commands, receipts or resources.
 * Existing viewedAt/backfill facts keep navigation separate from the decision. */
export function consumerLargePostgresWorkspace(now = new Date()) {
  const base = consumerStopFollowingWorkspace(now), at = now.toISOString()
  return createSnapshot({ ...base.data, actions: [...base.data.actions,
    ...Array.from({ length: 2095 }, (_, index) => ({ id: `consumer-large-action:${index}`,
      kind: 'manual' as const, title: `Synthetic large retained action ${index}`,
      opportunityId: 'consumer-stop-job', status: index % 2 ? 'doing' as const : 'todo' as const,
      estimatedMinutes: 10, leverage: 10, delayCost: 10, createdAt: at, updatedAt: at }))],
  }, at)
}
