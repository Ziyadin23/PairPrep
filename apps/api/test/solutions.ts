/** A correct Python body for every problem's starter code, keyed by slug. */
export const PYTHON_SOLUTIONS: Record<string, string> = {
  'pair-with-target-sum': `
    seen = {}
    for i, price in enumerate(prices):
        if target - price in seen:
            return [seen[target - price], i]
        seen[price] = i`,
  'bracket-balance': `
    stack = []
    pairs = {")": "(", "]": "[", "}": "{"}
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif not stack or stack.pop() != pairs[ch]:
            return False
    return not stack`,
  'best-contiguous-stretch': `
    best = current = changes[0]
    for change in changes[1:]:
        current = max(change, current + change)
        best = max(best, current)
    return best`,
  'turn-the-grid': `
    return [list(row) for row in zip(*grid[::-1])]`,
  'merge-booking-slots': `
    merged = []
    for start, end in sorted(slots):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged`,
  'longest-run-without-repeats': `
    last, start, best = {}, 0, 0
    for i, ch in enumerate(log):
        start = max(start, last.get(ch, -1) + 1)
        last[ch] = i
        best = max(best, i - start + 1)
    return best`,
  'slowest-reading-pace': `
    low, high = 1, max(chapters)
    while low < high:
        mid = (low + high) // 2
        if sum((c + mid - 1) // mid for c in chapters) <= nights:
            high = mid
        else:
            low = mid + 1
    return low`,
  'join-the-ropes': `
    import heapq
    heapq.heapify(ropes)
    effort = 0
    while len(ropes) > 1:
        both = heapq.heappop(ropes) + heapq.heappop(ropes)
        effort += both
        heapq.heappush(ropes, both)
    return effort`,
  'stretches-with-total': `
    seen, total, count = {0: 1}, 0, 0
    for amount in amounts:
        total += amount
        count += seen.get(total - goal, 0)
        seen[total] = seen.get(total, 0) + 1
    return count`,
  'count-land-regions': `
    left = {(r, c) for r, row in enumerate(grid) for c, cell in enumerate(row) if cell == "#"}
    regions = 0
    while left:
        regions += 1
        stack = [left.pop()]
        while stack:
            r, c = stack.pop()
            for cell in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if cell in left:
                    left.remove(cell)
                    stack.append(cell)
    return regions`,
  'trace-the-word': `
    used = set()
    def trace(r, c, i):
        if i == len(word):
            return True
        if not (0 <= r < len(grid) and 0 <= c < len(grid[0])):
            return False
        if (r, c) in used or grid[r][c] != word[i]:
            return False
        used.add((r, c))
        found = any(trace(r + y, c + x, i + 1) for y, x in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        used.remove((r, c))
        return found
    return any(trace(r, c, 0) for r in range(len(grid)) for c in range(len(grid[0])))`,
  'staircase-strides': `
    ways = [1] + [0] * n
    for step in range(1, n + 1):
        ways[step] = sum(ways[step - s] for s in set(strides) if s <= step) % 1000000007
    return ways[n]`,
  'fewest-coins': `
    best = [0] + [float("inf")] * amount
    for coin in coins:
        for value in range(coin, amount + 1):
            best[value] = min(best[value], best[value - coin] + 1)
    return best[amount] if best[amount] != float("inf") else -1`,
  'task-dependencies': `
    waiting = [0] * n
    after = [[] for _ in range(n)]
    for a, b in dependencies:
        waiting[a] += 1
        after[b].append(a)
    ready = [task for task in range(n) if waiting[task] == 0]
    for task in ready:
        for other in after[task]:
            waiting[other] -= 1
            if waiting[other] == 0:
                ready.append(other)
    return len(ready) == n`,
  'maze-shortest-path': `
    goal = (len(maze) - 1, len(maze[0]) - 1)
    if maze[0][0] == "#" or maze[goal[0]][goal[1]] == "#":
        return -1
    seen, frontier, moves = {(0, 0)}, [(0, 0)], 0
    while frontier:
        if goal in seen:
            return moves
        reached = []
        for r, c in frontier:
            for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= y <= goal[0] and 0 <= x <= goal[1] and maze[y][x] == "." and (y, x) not in seen:
                    seen.add((y, x))
                    reached.append((y, x))
        frontier = reached
        moves += 1
    return -1`,
  'rainwater-between-walls': `
    left, right = 0, len(heights) - 1
    left_max = right_max = water = 0
    while left < right:
        if heights[left] < heights[right]:
            left_max = max(left_max, heights[left])
            water += left_max - heights[left]
            left += 1
        else:
            right_max = max(right_max, heights[right])
            water += right_max - heights[right]
            right -= 1
    return water`,
  'edit-steps': `
    prev = list(range(len(target) + 1))
    for i, a in enumerate(source, 1):
        cur = [i]
        for j, b in enumerate(target, 1):
            cur.append(min(prev[j - 1] + (a != b), prev[j] + 1, cur[j - 1] + 1))
        prev = cur
    return prev[-1]`,
};
