export interface Diff<T> {
  added: Record<string, T>
  changed: Record<string, T>
  removed: string[]
}

export class Differ<T> {
  private readonly cache: Map<string, T> = new Map()

  constructor (private readonly valueGetter: (data: T) => string) {}

  addNewData (data: Record<string, T>): Diff<T> {
    const stateDiff: Diff<T> = {
      added: {},
      changed: {},
      removed: []
    }

    for (const key of [...this.cache.keys()].toSorted()) {
      if (!(key in data)) {
        stateDiff.removed.push(key)
        this.cache.delete(key)
      }
    }

    for (const key of Object.keys(data).toSorted()) {
      const value = data[key] as T
      const current = this.cache.get(key)

      if (current === undefined) {
        stateDiff.added[key] = value
        this.cache.set(key, value)
      } else if (this.valueGetter(current) !== this.valueGetter(value)) {
        stateDiff.changed[key] = value
        this.cache.set(key, value)
      }
    }

    return stateDiff
  }

  getAll (): Record<string, T> {
    return Object.fromEntries(this.cache.entries())
  }
}

export function fullDiff<T> (data: Record<string, T>): Diff<T> {
  return {
    added: sortRecord(data),
    changed: {},
    removed: []
  }
}

export function isDiffEmpty (diff: Diff<unknown>): boolean {
  return Object.keys(diff.added).length === 0 && Object.keys(diff.changed).length === 0 && diff.removed.length === 0
}

export function mergeDiffs<T> (a: Diff<T>, b: Diff<T>): Diff<T> {
  return {
    added: sortRecord({
      ...a.added,
      ...b.added
    }),
    changed: sortRecord({
      ...a.changed,
      ...b.changed
    }),
    removed: [...new Set([...a.removed, ...b.removed])].toSorted()
  }
}

function sortRecord<T> (data: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.keys(data).toSorted().map(key => [key, data[key] as T]))
}
