// LeetCode Hot 100 题单。每题：[题号, 标题, 网址名, 难度, 热度, 面试频率]。
// 热度与频率是作者整理的 0–1 估计值，只用来排「先做哪几道」。
const topics = [
  ['哈希表', [
    [1, '两数之和', 'two-sum', 'Easy', 1.0, 1.0],
    [49, '字母异位词分组', 'group-anagrams', 'Medium', 0.9, 0.7],
    [128, '最长连续序列', 'longest-consecutive-sequence', 'Medium', 0.85, 0.6]
  ]],
  ['双指针', [
    [283, '移动零', 'move-zeroes', 'Easy', 0.8, 0.6],
    [11, '盛最多水的容器', 'container-with-most-water', 'Medium', 0.85, 0.8],
    [15, '三数之和', '3sum', 'Medium', 0.95, 0.9],
    [42, '接雨水', 'trapping-rain-water', 'Hard', 0.9, 0.85]
  ]],
  ['滑动窗口', [
    [3, '无重复字符的最长子串', 'longest-substring-without-repeating-characters', 'Medium', 0.9, 0.85],
    [438, '找到字符串中所有字母异位词', 'find-all-anagrams-in-a-string', 'Medium', 0.7, 0.5]
  ]],
  ['子串', [
    [560, '和为 K 的子数组', 'subarray-sum-equals-k', 'Medium', 0.75, 0.6],
    [239, '滑动窗口最大值', 'sliding-window-maximum', 'Hard', 0.8, 0.7],
    [76, '最小覆盖子串', 'minimum-window-substring', 'Hard', 0.75, 0.6]
  ]],
  ['普通数组', [
    [53, '最大子数组和', 'maximum-subarray', 'Medium', 0.9, 0.85],
    [56, '合并区间', 'merge-intervals', 'Medium', 0.9, 0.9],
    [189, '轮转数组', 'rotate-array', 'Medium', 0.7, 0.5],
    [238, '除自身以外的数组乘积', 'product-of-array-except-self', 'Medium', 0.8, 0.75],
    [41, '缺失的第一个正数', 'first-missing-positive', 'Hard', 0.75, 0.65]
  ]],
  ['矩阵', [
    [73, '矩阵置零', 'set-matrix-zeroes', 'Medium', 0.6, 0.4],
    [54, '螺旋矩阵', 'spiral-matrix', 'Medium', 0.7, 0.55],
    [48, '旋转图像', 'rotate-image', 'Medium', 0.65, 0.5],
    [240, '搜索二维矩阵 II', 'search-a-2d-matrix-ii', 'Medium', 0.65, 0.5]
  ]],
  ['链表', [
    [160, '相交链表', 'intersection-of-two-linked-lists', 'Easy', 0.6, 0.45],
    [206, '反转链表', 'reverse-linked-list', 'Easy', 0.9, 0.9],
    [234, '回文链表', 'palindrome-linked-list', 'Easy', 0.65, 0.5],
    [141, '环形链表', 'linked-list-cycle', 'Easy', 0.75, 0.7],
    [142, '环形链表 II', 'linked-list-cycle-ii', 'Medium', 0.7, 0.6],
    [21, '合并两个有序链表', 'merge-two-sorted-lists', 'Easy', 0.85, 0.8],
    [2, '两数相加', 'add-two-numbers', 'Medium', 0.8, 0.75],
    [19, '删除链表的倒数第 N 个结点', 'remove-nth-node-from-end-of-list', 'Medium', 0.75, 0.65],
    [24, '两两交换链表中的节点', 'swap-nodes-in-pairs', 'Medium', 0.65, 0.5],
    [25, 'K 个一组翻转链表', 'reverse-nodes-in-k-group', 'Hard', 0.7, 0.55],
    [138, '随机链表的复制', 'copy-list-with-random-pointer', 'Medium', 0.65, 0.5],
    [148, '排序链表', 'sort-list', 'Medium', 0.7, 0.55],
    [23, '合并 K 个升序链表', 'merge-k-sorted-lists', 'Hard', 0.75, 0.6],
    [146, 'LRU 缓存', 'lru-cache', 'Medium', 0.9, 0.95]
  ]],
  ['二叉树', [
    [94, '二叉树的中序遍历', 'binary-tree-inorder-traversal', 'Easy', 0.8, 0.7],
    [104, '二叉树的最大深度', 'maximum-depth-of-binary-tree', 'Easy', 0.85, 0.8],
    [226, '翻转二叉树', 'invert-binary-tree', 'Easy', 0.8, 0.75],
    [101, '对称二叉树', 'symmetric-tree', 'Easy', 0.8, 0.7],
    [543, '二叉树的直径', 'diameter-of-binary-tree', 'Easy', 0.85, 0.75],
    [102, '二叉树的层序遍历', 'binary-tree-level-order-traversal', 'Medium', 0.85, 0.8],
    [108, '将有序数组转换为二叉搜索树', 'convert-sorted-array-to-binary-search-tree', 'Easy', 0.65, 0.5],
    [98, '验证二叉搜索树', 'validate-binary-search-tree', 'Medium', 0.8, 0.7],
    [230, '二叉搜索树中第 K 小的元素', 'kth-smallest-element-in-a-bst', 'Medium', 0.7, 0.55],
    [199, '二叉树的右视图', 'binary-tree-right-side-view', 'Medium', 0.7, 0.55],
    [114, '二叉树展开为链表', 'flatten-binary-tree-to-linked-list', 'Medium', 0.65, 0.5],
    [105, '从前序与中序遍历序列构造二叉树', 'construct-binary-tree-from-preorder-and-inorder-traversal', 'Medium', 0.7, 0.55],
    [437, '路径总和 III', 'path-sum-iii', 'Medium', 0.65, 0.45],
    [236, '二叉树的最近公共祖先', 'lowest-common-ancestor-of-a-binary-tree', 'Medium', 0.8, 0.7],
    [124, '二叉树中的最大路径和', 'binary-tree-maximum-path-sum', 'Hard', 0.75, 0.65]
  ]],
  ['图论', [
    [200, '岛屿数量', 'number-of-islands', 'Medium', 0.9, 0.85],
    [994, '腐烂的橘子', 'rotting-oranges', 'Medium', 0.7, 0.55],
    [207, '课程表', 'course-schedule', 'Medium', 0.8, 0.7],
    [208, '实现 Trie (前缀树)', 'implement-trie-prefix-tree', 'Medium', 0.75, 0.6]
  ]],
  ['回溯算法', [
    [46, '全排列', 'permutations', 'Medium', 0.85, 0.8],
    [78, '子集', 'subsets', 'Medium', 0.8, 0.7],
    [17, '电话号码的字母组合', 'letter-combinations-of-a-phone-number', 'Medium', 0.75, 0.65],
    [39, '组合总和', 'combination-sum', 'Medium', 0.8, 0.7],
    [22, '括号生成', 'generate-parentheses', 'Medium', 0.75, 0.65],
    [79, '单词搜索', 'word-search', 'Medium', 0.7, 0.55],
    [131, '分割回文串', 'palindrome-partitioning', 'Medium', 0.65, 0.5],
    [51, 'N 皇后', 'n-queens', 'Hard', 0.8, 0.75]
  ]],
  ['二分查找', [
    [35, '搜索插入位置', 'search-insert-position', 'Easy', 0.7, 0.55],
    [74, '搜索二维矩阵', 'search-a-2d-matrix', 'Medium', 0.65, 0.45],
    [34, '在排序数组中查找元素的第一个和最后一个位置', 'find-first-and-last-position-of-element-in-sorted-array', 'Medium', 0.75, 0.65],
    [33, '搜索旋转排序数组', 'search-in-rotated-sorted-array', 'Medium', 0.8, 0.7],
    [153, '寻找旋转排序数组中的最小值', 'find-minimum-in-rotated-sorted-array', 'Medium', 0.7, 0.55],
    [4, '寻找两个正序数组的中位数', 'median-of-two-sorted-arrays', 'Hard', 0.85, 0.75]
  ]],
  ['栈', [
    [20, '有效的括号', 'valid-parentheses', 'Easy', 0.9, 0.9],
    [155, '最小栈', 'min-stack', 'Medium', 0.8, 0.7],
    [394, '字符串解码', 'decode-string', 'Medium', 0.75, 0.6],
    [739, '每日温度', 'daily-temperatures', 'Medium', 0.8, 0.7],
    [84, '柱状图中最大的矩形', 'largest-rectangle-in-histogram', 'Hard', 0.75, 0.6]
  ]],
  ['堆', [
    [215, '数组中的第 K 个最大元素', 'kth-largest-element-in-an-array', 'Medium', 0.85, 0.8],
    [347, '前 K 个高频元素', 'top-k-frequent-elements', 'Medium', 0.8, 0.7],
    [295, '数据流的中位数', 'find-median-from-data-stream', 'Hard', 0.8, 0.7]
  ]],
  ['贪心算法', [
    [121, '买卖股票的最佳时机', 'best-time-to-buy-and-sell-stock', 'Easy', 0.9, 0.9],
    [55, '跳跃游戏', 'jump-game', 'Medium', 0.75, 0.6],
    [45, '跳跃游戏 II', 'jump-game-ii', 'Medium', 0.7, 0.55],
    [763, '划分字母区间', 'partition-labels', 'Medium', 0.65, 0.45]
  ]],
  ['动态规划', [
    [70, '爬楼梯', 'climbing-stairs', 'Easy', 0.85, 0.8],
    [118, '杨辉三角', 'pascals-triangle', 'Easy', 0.65, 0.45],
    [198, '打家劫舍', 'house-robber', 'Medium', 0.85, 0.8],
    [279, '完全平方数', 'perfect-squares', 'Medium', 0.75, 0.6],
    [322, '零钱兑换', 'coin-change', 'Medium', 0.85, 0.8],
    [139, '单词拆分', 'word-break', 'Medium', 0.8, 0.7],
    [300, '最长递增子序列', 'longest-increasing-subsequence', 'Medium', 0.85, 0.75],
    [152, '乘积最大子数组', 'maximum-product-subarray', 'Medium', 0.75, 0.6],
    [416, '分割等和子集', 'partition-equal-subset-sum', 'Medium', 0.7, 0.55]
  ]],
  ['多维动态规划', [
    [62, '不同路径', 'unique-paths', 'Medium', 0.8, 0.7],
    [64, '最小路径和', 'minimum-path-sum', 'Medium', 0.75, 0.6],
    [5, '最长回文子串', 'longest-palindromic-substring', 'Medium', 0.9, 0.85],
    [1143, '最长公共子序列', 'longest-common-subsequence', 'Medium', 0.8, 0.7],
    [72, '编辑距离', 'edit-distance', 'Medium', 0.85, 0.8]
  ]],
  ['技巧', [
    [136, '只出现一次的数字', 'single-number', 'Easy', 0.8, 0.7],
    [169, '多数元素', 'majority-element', 'Easy', 0.75, 0.6],
    [75, '颜色分类', 'sort-colors', 'Medium', 0.75, 0.65],
    [31, '下一个排列', 'next-permutation', 'Medium', 0.6, 0.4],
    [287, '寻找重复数', 'find-the-duplicate-number', 'Medium', 0.7, 0.55],
    [134, '加油站', 'gas-station', 'Medium', 0.65, 0.45]
  ]]
]

export const groups = topics.map(([name, items]) => ({
  name,
  problems: items.map(([id, title, slug, difficulty, hot, frequency]) => ({ id, title, slug, difficulty, hot, frequency }))
}))
export const problems = groups.flatMap((group) => group.problems)

export const statuses = ['未开始', '看答案完成', '独立完成', '秒杀']
export const difficulties = { Easy: '简单', Medium: '中等', Hard: '困难' }
// 站内已经写过讲解的题
export const articles = { 146: '/algorithms/lru-cache' }

const day = 86_400_000
const ids = new Set(problems.map((problem) => String(problem.id)))
const count = (value) => Number.isInteger(value) && value > 0 ? Math.min(value, 9999) : 0
const validDate = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value))

// 读取浏览器存储或导入文件时，只留下认识的题目和合法的字段。
export function cleanProgress(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  return Object.fromEntries(Object.entries(input).filter(([id, item]) => ids.has(id) && item && typeof item === 'object').map(([id, item]) => [id, {
    status: [0, 1, 2, 3].includes(item.status) ? item.status : 0,
    attempts: count(item.attempts),
    mistakes: count(item.mistakes),
    reviewedAt: validDate(item.reviewedAt) ? item.reviewedAt : '',
    note: typeof item.note === 'string' ? item.note.slice(0, 50_000) : '',
    history: Array.isArray(item.history)
      ? item.history.filter((entry) => entry && validDate(entry.at) && [0, 1, 2, 3].includes(entry.status)).slice(0, 20).map((entry) => ({ at: entry.at, status: entry.status, mistake: entry.mistake === true }))
      : []
  }]))
}

export const emptyItem = () => ({ status: 0, attempts: 0, mistakes: 0, reviewedAt: '', note: '', history: [] })

export function review(item, status, mistake, now = new Date()) {
  const at = now.toISOString()
  return {
    ...emptyItem(), ...item, status, reviewedAt: at,
    attempts: (item?.attempts || 0) + 1,
    mistakes: (item?.mistakes || 0) + (mistake ? 1 : 0),
    history: [{ at, status, mistake }, ...(item?.history || [])].slice(0, 20)
  }
}

export const daysSince = (item, now = Date.now()) => item?.reviewedAt ? Math.max(0, Math.floor((now - Date.parse(item.reviewedAt)) / day)) : null

// 越常考、错得越多、隔得越久，分数越高。
export function score(problem, item, now = Date.now()) {
  const days = daysSince(item, now)
  return .3 * problem.hot + .25 * problem.frequency + .2 * Math.min((item?.mistakes || 0) / 4, 1) +
    .15 * (days === null ? 1 : Math.min(days / 30, 1)) + .1 * { Easy: .3, Medium: .6, Hard: 1 }[problem.difficulty]
}

// 今天练过的不再推荐；已经秒杀的隔 30 天再出现一次。
export function recommend(progress, limit = 5, now = Date.now()) {
  return problems.filter((problem) => {
    const item = progress[problem.id], days = daysSince(item, now)
    return days === null || days >= (item.status === 3 ? 30 : 1)
  }).map((problem) => ({ ...problem, score: score(problem, progress[problem.id], now) }))
    .sort((a, b) => b.score - a.score).slice(0, limit)
}

export function reason(problem, item, now = Date.now()) {
  const days = daysSince(item, now)
  if (days === null) return problem.frequency >= .8 ? '常考，还没做过' : '还没做过'
  return item.mistakes ? `错过 ${item.mistakes} 次，${days} 天没碰了` : `${days} 天没碰了`
}
