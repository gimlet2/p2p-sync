function compareStrings(left, right) {
  if (left === right) return 0
  return left < right ? -1 : 1
}

export function compareOperations(left, right) {
  if (left.lamport !== right.lamport) return left.lamport - right.lamport

  const leftTimestamp = left.timestamp ?? 0
  const rightTimestamp = right.timestamp ?? 0
  if (leftTimestamp !== rightTimestamp) return leftTimestamp - rightTimestamp

  const authorComparison = compareStrings(left.author, right.author)
  if (authorComparison !== 0) return authorComparison

  return compareStrings(left.opId, right.opId)
}

export function foldLedger(operations) {
  const nextState = {}
  for (const operation of operations) {
    nextState[operation.key] = operation.value
  }
  return nextState
}

export function mergeLedgers(currentOperations, incomingOperations) {
  const byOpId = new Map()
  for (const operation of [...currentOperations, ...incomingOperations]) {
    if (
      operation == null ||
      typeof operation.opId !== 'string' ||
      typeof operation.key !== 'string' ||
      typeof operation.author !== 'string' ||
      typeof operation.lamport !== 'number'
    ) {
      continue
    }

    byOpId.set(operation.opId, operation)
  }

  const operations = [...byOpId.values()].sort(compareOperations)
  const state = foldLedger(operations)
  const maxLamport = operations.reduce(
    (result, operation) => Math.max(result, operation.lamport),
    0
  )

  return { operations, state, maxLamport }
}

export function createOperation({ key, value, author, lamport }) {
  return {
    opId: `${lamport}:${author}:${crypto.randomUUID()}`,
    key,
    value,
    author,
    lamport,
    timestamp: Date.now()
  }
}
