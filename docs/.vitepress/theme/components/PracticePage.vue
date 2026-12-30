<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { withBase } from 'vitepress'
import { articles, cleanProgress, difficulties, emptyItem, groups, problems, reason, recommend, review, statuses } from '../../../practice.js'

const storageKey = 'okzu:hot100'
const template = ['核心思路', '解题步骤', '易错点', '面试怎么讲', '时间空间复杂度', '代码', '相似题'].map((name) => `## ${name}\n\n`).join('\n')
const progress = ref({})
const ready = ref(false)
const message = ref('')
const opened = ref(null)
const preview = ref('')
const filter = reactive({ text: '', difficulty: '', status: '' })
const fileInput = ref(null)
let markdown

const itemOf = (id) => progress.value[id] || emptyItem()
const done = computed(() => problems.filter((problem) => itemOf(problem.id).status >= 2).length)
const started = computed(() => problems.filter((problem) => itemOf(problem.id).status > 0).length)
const suggestions = computed(() => ready.value ? recommend(progress.value) : [])
const visible = computed(() => {
  const text = filter.text.trim().toLowerCase()
  return groups.map((group) => ({
    ...group,
    done: group.problems.filter((problem) => itemOf(problem.id).status >= 2).length,
    matches: group.problems.filter((problem) =>
      (!text || problem.title.toLowerCase().includes(text) || String(problem.id) === text || problem.slug.includes(text) || group.name.includes(text)) &&
      (!filter.difficulty || problem.difficulty === filter.difficulty) &&
      (filter.status === '' || itemOf(problem.id).status === Number(filter.status)))
  })).filter((group) => group.matches.length)
})
const formatTime = (value) => new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value))

function store() {
  try { localStorage.setItem(storageKey, JSON.stringify(progress.value)); return true } catch {
    message.value = '浏览器没能存下来，可能是无痕模式或空间已满。请先导出进度。'
    return false
  }
}
function setStatus(id, status, mistake = false) {
  progress.value = { ...progress.value, [id]: review(itemOf(id), status, mistake) }
  if (store()) message.value = mistake ? '记下了，这道题会更早回到推荐里。' : ''
}
function setNote(id, note) {
  progress.value = { ...progress.value, [id]: { ...itemOf(id), note } }
  store()
}
function toggle(id) {
  opened.value = opened.value === id ? null : id
  preview.value = ''
}
async function jump(id) {
  Object.assign(filter, { text: '', difficulty: '', status: '' })
  opened.value = id
  preview.value = ''
  await nextTick()
  const row = document.getElementById(`p-${id}`)
  row?.scrollIntoView({ block: 'center' })
  row?.querySelector('button')?.focus({ preventScroll: true })
}
async function togglePreview(id) {
  if (preview.value) { preview.value = ''; return }
  if (!markdown) markdown = new (await import('markdown-it')).default({ html: false, linkify: true, breaks: true })
  preview.value = markdown.render(itemOf(id).note)
}
function exportProgress() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'okzu-hot100', version: 1, progress: progress.value }, null, 2)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: 'hot100-progress.json' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function importProgress(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    const data = JSON.parse(await file.text())
    if (data?.app !== 'okzu-hot100') throw new Error('wrong file')
    const next = cleanProgress(data.progress)
    if (Object.keys(progress.value).length && !confirm('导入会替换这个浏览器里现有的进度和笔记，继续吗？')) return
    progress.value = next
    if (store()) message.value = `已导入 ${Object.keys(next).length} 道题的记录。`
  } catch { message.value = '这个文件读不出来，请选择从这里导出的 hot100-progress.json。' }
}

onMounted(() => {
  try { progress.value = cleanProgress(JSON.parse(localStorage.getItem(storageKey))) } catch {}
  ready.value = true
})
</script>

<template>
  <div class="practice">
    <header>
      <h1>Hot 100 刷题</h1>
      <p>按专题过一遍 LeetCode Hot 100，给每道题记下掌握到什么程度。进度和笔记只存在你这个浏览器里，换设备前先导出。</p>
    </header>

    <div class="overview">
      <section aria-labelledby="progress-title">
        <h2 id="progress-title">{{ done }} / {{ problems.length }}</h2>
        <progress :value="done" :max="problems.length">{{ done }}%</progress>
        <p>{{ started ? `能独立做出来的题。另有 ${started - done} 道还要看答案。` : '能独立做出来的题。做完一道，在下面改一下它的进度。' }}</p>
        <div class="data-actions">
          <button type="button" @click="exportProgress">导出进度</button>
          <button type="button" @click="fileInput.click()">导入</button>
          <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="importProgress">
        </div>
      </section>
      <section aria-labelledby="today-title">
        <h2 id="today-title">今天先做这几道</h2>
        <ol v-if="suggestions.length" class="today">
          <li v-for="problem in suggestions" :key="problem.id"><button type="button" @click="jump(problem.id)"><span>{{ problem.id }}. {{ problem.title }}</span><small>{{ reason(problem, progress[problem.id]) }}</small></button></li>
        </ol>
        <p v-else-if="ready">今天的都练完了，明天再来。</p>
      </section>
    </div>

    <div class="filters">
      <input v-model="filter.text" type="search" placeholder="题名、题号或专题" aria-label="查找题目">
      <select v-model="filter.difficulty" aria-label="按难度筛选"><option value="">全部难度</option><option v-for="(name, key) in difficulties" :key="key" :value="key">{{ name }}</option></select>
      <select v-model="filter.status" aria-label="按掌握程度筛选"><option value="">全部进度</option><option v-for="(name, index) in statuses" :key="name" :value="String(index)">{{ name }}</option></select>
    </div>
    <p class="message" role="status">{{ message }}</p>

    <section v-for="group in visible" :key="group.name" class="series">
      <div><h2 class="series-name">{{ group.name }}</h2><p class="series-about">{{ group.done }} / {{ group.problems.length }}</p></div>
      <ul class="rows">
        <li v-for="problem in group.matches" :id="`p-${problem.id}`" :key="problem.id" :class="{ open: opened === problem.id }">
          <div class="row">
            <button type="button" class="row-title" :aria-expanded="opened === problem.id" @click="toggle(problem.id)"><span>{{ problem.id }}</span>{{ problem.title }}</button>
            <small :class="problem.difficulty.toLowerCase()">{{ difficulties[problem.difficulty] }}</small>
            <select :value="itemOf(problem.id).status" :class="`s${itemOf(problem.id).status}`" :aria-label="`${problem.title}的掌握程度`" @change="setStatus(problem.id, Number($event.target.value))"><option v-for="(name, index) in statuses" :key="name" :value="index">{{ name }}</option></select>
          </div>
          <div v-if="opened === problem.id" class="detail">
            <div class="detail-actions">
              <a :href="`https://leetcode.cn/problems/${problem.slug}/`" target="_blank" rel="noreferrer">去 LeetCode 做题</a>
              <a v-if="articles[problem.id]" :href="withBase(articles[problem.id])">看站内讲解</a>
              <button type="button" @click="setStatus(problem.id, itemOf(problem.id).status || 1, true)">这次做错了</button>
            </div>
            <div class="note-head">
              <label :for="`note-${problem.id}`">笔记</label>
              <button v-if="!itemOf(problem.id).note" type="button" @click="setNote(problem.id, template)">套用模板</button>
              <button v-else type="button" @click="togglePreview(problem.id)">{{ preview ? '继续编辑' : '预览' }}</button>
            </div>
            <div v-if="preview" class="note-preview vp-doc" v-html="preview"></div>
            <textarea v-else :id="`note-${problem.id}`" :value="itemOf(problem.id).note" rows="7" placeholder="思路、易错点、复杂度。支持 Markdown，边写边存。" @input="setNote(problem.id, $event.target.value)"></textarea>
            <p v-if="itemOf(problem.id).attempts" class="history">练过 {{ itemOf(problem.id).attempts }} 次，错 {{ itemOf(problem.id).mistakes }} 次。最近：<template v-for="(entry, index) in itemOf(problem.id).history.slice(0, 3)" :key="entry.at">{{ index ? '；' : '' }}{{ formatTime(entry.at) }} {{ entry.mistake ? '做错' : statuses[entry.status] }}</template></p>
          </div>
        </li>
      </ul>
    </section>
    <p v-if="!visible.length" class="none">没有符合条件的题，换个筛选试试。</p>
  </div>
</template>

<style scoped>
.practice button { font-size: 1rem; }
.practice { max-width: 1088px; margin: 0 auto; padding: 56px 32px 96px; }
h1, h2 { font-family: var(--display); font-weight: 400; letter-spacing: 0; }
h1 { font-size: 3rem; line-height: 1.2; }
header p { max-width: 38em; margin-top: 12px; color: var(--muted); font-size: 1.0625rem; line-height: 1.8; }
.overview { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.7fr); gap: 32px 56px; margin-top: 40px; padding: 32px; border-radius: 14px; background: var(--surface); }
.overview h2 { font-size: 1.75rem; line-height: 1.3; }
.overview p { margin-top: 10px; color: var(--muted); line-height: 1.7; }
progress { display: block; width: 100%; height: 10px; margin-top: 14px; overflow: hidden; border: 0; border-radius: 5px; background: var(--sunken); appearance: none; }
progress::-webkit-progress-bar { background: var(--sunken); }
progress::-webkit-progress-value { background: var(--link); }
progress::-moz-progress-bar { background: var(--link); }
.data-actions { display: flex; gap: 20px; margin-top: 12px; }
.data-actions button, .note-head button, .detail-actions :is(a, button) { min-height: 40px; color: var(--link); text-decoration: underline; text-underline-offset: 4px; }
.today { margin-top: 8px; }
.today button { display: flex; justify-content: space-between; gap: 16px; width: 100%; min-height: 40px; padding: 7px 0; text-align: left; line-height: 1.6; }
.today button:hover { color: var(--link); }
.today small { flex: none; color: var(--muted); font-size: .875rem; line-height: 1.85; }
.filters { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 12px; margin-top: 40px; }
input[type='search'], select, textarea { min-height: 44px; padding: 0 14px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--text); font: 1rem var(--body); }
select { appearance: auto; }
:is(input, select, textarea):focus-visible { outline: 3px solid var(--link); outline-offset: 1px; }
.message { min-height: 28px; margin: 10px 0; color: var(--link); line-height: 28px; }
.rows li { border-radius: 10px; scroll-margin: 100px; }
.rows li.open { margin: 6px 0; background: var(--surface); }
.row { display: grid; grid-template-columns: minmax(0, 1fr) 3rem 8.5rem; align-items: center; gap: 12px; padding: 4px 12px; }
.row-title { display: grid; grid-template-columns: 2.75rem minmax(0, 1fr); min-height: 44px; align-items: center; text-align: left; line-height: 1.5; }
.row-title:hover { color: var(--link); }
.row-title span { color: var(--muted); font-variant-numeric: tabular-nums; }
.row small { color: var(--muted); font-size: .875rem; }
.row small.hard { color: var(--hl-num); }
.row select { min-height: 40px; padding: 0 8px; background: transparent; color: var(--muted); font-size: .9375rem; }
.row select:is(.s2, .s3) { color: var(--hl-str); }
.row select.s1 { color: var(--hl-num); }
.row option { color: var(--text); background: var(--surface); }
.detail { padding: 4px 20px 20px; }
.detail-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 24px; }
.detail-actions a { display: inline-flex; align-items: center; }
.note-head { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; font-weight: 600; }
.note-head button { font-weight: 400; }
textarea { display: block; width: 100%; padding: 12px 14px; background: var(--bg); line-height: 1.7; resize: vertical; }
.note-preview { padding: 4px 16px 12px; border-radius: 8px; background: var(--bg); overflow-wrap: anywhere; }
.history { margin-top: 10px; color: var(--muted); font-size: .875rem; line-height: 1.7; }
.none { padding: 40px 0; border-top: 1px solid var(--line); color: var(--muted); }
@media (max-width: 760px) {
  .practice { padding: 32px 24px 64px; }
  h1 { font-size: 2.25rem; }
  .overview { grid-template-columns: minmax(0, 1fr); padding: 24px 20px; }
  .filters { grid-template-columns: 1fr 1fr; }
  .filters input { grid-column: 1 / -1; }
  .rows { margin: 0 -12px; }
  .row { grid-template-columns: minmax(0, 1fr) 2.25rem 7.5rem; gap: 8px; }
  .today button { flex-direction: column; gap: 0; }
}
</style>
