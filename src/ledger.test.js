import { describe, expect, it } from 'vitest'
import { compareOperations, mergeLedgers } from './ledger'

describe('compareOperations', () => {
  it('orders by lamport, then timestamp, then author, then opId', () => {
    const operations = [
      { opId: 'c', key: 'k', value: 3, author: 'peer-c', lamport: 1, timestamp: 10 },
      { opId: 'a', key: 'k', value: 1, author: 'peer-a', lamport: 0, timestamp: 40 },
      { opId: 'b', key: 'k', value: 2, author: 'peer-b', lamport: 1, timestamp: 5 },
      { opId: 'd', key: 'k', value: 4, author: 'peer-a', lamport: 1, timestamp: 5 }
    ]

    const sortedIds = operations.sort(compareOperations).map((operation) => operation.opId)
    expect(sortedIds).toEqual(['a', 'd', 'b', 'c'])
  })

  it('uses opId as final tie-breaker', () => {
    const operations = [
      { opId: 'z', key: 'k', value: 2, author: 'peer-a', lamport: 2, timestamp: 100 },
      { opId: 'a', key: 'k', value: 1, author: 'peer-a', lamport: 2, timestamp: 100 }
    ]

    const sortedIds = operations.sort(compareOperations).map((operation) => operation.opId)
    expect(sortedIds).toEqual(['a', 'z'])
  })
})

describe('mergeLedgers', () => {
  it('deduplicates operations and resolves latest value deterministically', () => {
    const left = [
      { opId: '1', key: 'balance', value: 100, author: 'peer-a', lamport: 1, timestamp: 1 },
      { opId: '2', key: 'balance', value: 120, author: 'peer-b', lamport: 2, timestamp: 1 }
    ]
    const right = [
      { opId: '2', key: 'balance', value: 120, author: 'peer-b', lamport: 2, timestamp: 1 },
      { opId: '3', key: 'balance', value: 130, author: 'peer-c', lamport: 2, timestamp: 2 }
    ]

    const merged = mergeLedgers(left, right)
    expect(merged.operations).toHaveLength(3)
    expect(merged.state).toEqual({ balance: 130 })
    expect(merged.maxLamport).toBe(2)
  })
})
