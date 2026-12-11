// Shared by world generation (priority flood) and pathfinding (Dijkstra).
/** Min-heap of tile indices keyed by a value. Parallel arrays, reusable via `clear` (no per-push garbage). */
export class Heap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size(): number {
    return this.vals.length;
  }
  clear(): void {
    this.keys.length = 0;
    this.vals.length = 0;
  }
  push(k: number, v: number): void {
    const { keys, vals } = this;
    let c = vals.length;
    keys.push(k);
    vals.push(v);
    while (c > 0) {
      const p = (c - 1) >> 1;
      if ((keys[p] as number) <= k) break;
      keys[c] = keys[p] as number;
      vals[c] = vals[p] as number;
      c = p;
    }
    keys[c] = k;
    vals[c] = v;
  }
  pop(): number {
    const { keys, vals } = this;
    const top = vals[0] as number;
    const k = keys.pop() as number;
    const v = vals.pop() as number;
    const n = vals.length;
    if (!n) return top;
    let p = 0;
    for (;;) {
      const l = 2 * p + 1;
      if (l >= n) break;
      const r = l + 1;
      const m = r < n && (keys[r] as number) < (keys[l] as number) ? r : l;
      if ((keys[m] as number) >= k) break;
      keys[p] = keys[m] as number;
      vals[p] = vals[m] as number;
      p = m;
    }
    keys[p] = k;
    vals[p] = v;
    return top;
  }
}
