// 把 Obsidian 笔记仓库（llm-notes）导入博客。
//   node scripts/import-notes.js <笔记仓库路径>                 只更新 docs/ 与配图
//   node scripts/import-notes.js <笔记仓库路径> --sql <文件名>   同时生成 Netlify 数据库迁移
// 迁移使用 ON CONFLICT DO NOTHING：不会覆盖已经在 /write 里改过的文章。
// 已经在线上执行过的迁移文件不要再改，新增笔记请换一个更晚的文件名。
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'
import { categories } from '../docs/categories.js'
import { slugify } from '../docs/markdown.js'
import { notes } from './notes-map.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = path.resolve(process.argv[2] || '')
if (!process.argv[2] || !existsSync(source)) throw new Error('请提供笔记仓库路径。')
const sqlName = process.argv.includes('--sql') ? process.argv[process.argv.indexOf('--sql') + 1] : ''
const warnings = []

const cleanTitle = (text) => text
  .replace(/\s*——\s*精(?:讲|读笔记)$/, '').replace(/（精讲）$/, '').trim()

function firstCommitDate(file) {
  return execFileSync('git', ['-C', source, 'log', '--diff-filter=A', '--follow', '--format=%as', '--', file], { encoding: 'utf8' }).trim().split('\n').pop()
}

const plain = (text) => text
  .replace(/!?\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (_, target, label) => label || target.split('/').pop())
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\^[^\]]+\]/g, '')
  .replace(/[*`]|\$+/g, '').replace(/\s+/g, ' ').trim()

// 摘要取笔记自己的话：优先「本篇定位」，其次第一段正文。
function describe(body) {
  const goal = body.match(/^> .*?本篇定位[:：]\s*(.+)$/m)?.[1]
  const skip = /^(?:#|---|\||```|\$\$|!\[|- |\d+\. |> ?(?:\*\*)?(?:出处|原文|范围|所属|论文|作者|来源|书名|本地|上一篇|目录|实际核验|说明|用法|面向|本目录))/
  const paragraph = body.replace(/^```[\s\S]*?^```/gm, '').split(/\n\s*\n/).map((item) => item.trim())
    .find((item) => item && !skip.test(item) && plain(item).length > 24)
  const text = plain(goal || (paragraph || '').replace(/^> ?/gm, ''))
  if (text.length <= 110) return text
  const cut = text.slice(0, 110)
  const stop = Math.max(...['。', '；', '！', '？'].map((mark) => cut.lastIndexOf(mark)))
  return stop > 30 ? cut.slice(0, stop + 1) : `${cut}…`
}

const loaded = notes.map((note) => {
  const raw = readFileSync(path.join(source, note.file), 'utf8').replace(/\r\n/g, '\n')
  const front = raw.match(/^---\n([\s\S]*?)\n---\n/)
  const meta = YAML.parse(front[1])
  const body = raw.slice(front[0].length).trim()
  return {
    ...note, meta, body,
    url: `/${note.key}/${note.slug}`,
    title: note.title || cleanTitle(body.match(/^# (.+)$/m)[1]),
    date: String(meta.created || firstCommitDate(note.file)).slice(0, 10)
  }
})
const byPath = new Map(loaded.map((note) => [note.file.replace(/\.md$/, ''), note]))
const byName = new Map(loaded.map((note) => [path.posix.basename(note.file, '.md'), note]))
const headings = (note) => new Set([...note.body.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^#{1,6} (.+)$/gm)].map((match) => slugify(plain(match[1]))))

function convertText(note, text) {
  const directory = path.posix.dirname(note.file)
  const link = (target, label) => {
    const [name, heading] = target.split('#')
    const goal = name ? byPath.get(name.trim()) || byName.get(name.trim().split('/').pop()) : note
    if (!goal) { warnings.push(`${note.file}: 找不到 [[${target}]]`); return label || target }
    const anchor = heading ? slugify(plain(heading)) : ''
    if (anchor && !headings(goal).has(anchor)) warnings.push(`${note.file}: 标题不存在 [[${target}]]`)
    return `[${label || heading || goal.title}](${name ? goal.url : ''}${anchor ? `#${anchor}` : ''})`
  }
  return text
    // 行内代码与公式原样保留，只处理其余文字。
    .replace(/(`[^`\n]+`|\$\$[\s\S]*?\$\$|(?<![\\$])\$[^$\n]+\$)|\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (all, keep, target, label) => keep || link(target, label))
    .replace(/!\[([^\]]*)\]\((assets\/[^)]+)\)/g, (_, alt, file) => {
      const folder = note.images
      const from = path.join(source, directory, file)
      if (!folder || !existsSync(from)) { warnings.push(`${note.file}: 图片缺失 ${file}`); return '' }
      const target = path.join(root, 'docs/public/images/notes', folder)
      mkdirSync(target, { recursive: true })
      copyFileSync(from, path.join(target, path.basename(file)))
      return `![${alt}](/images/notes/${folder}/${path.basename(file)})`
    })
    // 指向作者电脑的链接对访客无效，只保留文字。
    .replace(/\[([^\]]+)\]\(\/(?:Users|home)\/[^)]*\)/g, '$1')
    .replace(/^> 本地 PDF：.*\n/gm, '')
    .replace(/\]\(([^)/:#]+)\.md\)/g, (all, name) => {
      const goal = byPath.get(path.posix.join(directory, name))
      if (!goal) { warnings.push(`${note.file}: 找不到 ${name}.md`); return all }
      return `](${goal.url})`
    })
    .replace(/^(\s*)- \[ \] /gm, '$1- ☐ ').replace(/^(\s*)- \[x\] /gmi, '$1- ☑ ')
    // 跟在文字后面的 $$…$$ 需要独占一行才会按块级公式渲染。
    .replace(/^(\s*)([-*] )?(.*\S)[ \t]*\$\$([^$\n]+)\$\$[ \t]*$/gm, (all, indent, bullet, before, math) => {
      if (before.includes('$$') || before.trim() === '>') return all
      const inner = indent + ' '.repeat((bullet || '').length)
      return `${indent}${bullet || ''}${before}\n\n${inner}$$${math}$$`
    })
}

function convert(note) {
  let body = note.body.replace(/^# .+$/m, () => `# ${note.title}`)
  for (const [from, to] of note.replace || []) {
    if (body.search(from) < 0) warnings.push(`${note.file}: 替换文本已变化`)
    body = body.replace(from, () => to)
  }
  const parts = body.split(/(^(?: *> ?)? *```[^\n]*\n[\s\S]*?^(?: *> ?)? *```[ \t]*$)/m)
  return `${parts.map((part, index) => index % 2 ? part : convertText(note, part)).join('').trim()}\n`
}

const rows = loaded.map((note) => {
  const body = convert(note)
  const minutes = Math.max(3, Math.round(body.replace(/^```[\s\S]*?^```/gm, '').replace(/\s/g, '').length / 450))
  return {
    ...note, body,
    description: note.description || describe(note.body),
    tags: [...new Set((note.meta.tags || []).map(String))].filter((tag) => !['MOC', '索引'].includes(tag)).slice(0, 6),
    readingTime: `约 ${minutes} 分钟`
  }
})

for (const row of rows) {
  const front = YAML.stringify({
    title: row.title, description: row.description, date: row.date,
    category: categories.find((item) => item.key === row.key).name, tags: row.tags, readingTime: row.readingTime
  }, { lineWidth: 0 })
  writeFileSync(path.join(root, 'docs', row.key, `${row.slug}.md`), `---\n${front}---\n\n${row.body}`)
}

if (sqlName) {
  // 由网址推导固定 id，重复生成时结果一致。
  const id = (url) => createHash('sha256').update(`llm-notes:${url}`).digest('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5')
  const text = (value) => `'${String(value).replace(/'/g, "''")}'`
  const values = rows.map((row) => {
    if (row.body.includes('$article$')) throw new Error(`${row.file} 含有保留标记`)
    return `(${text(id(row.url))},${text(row.key)},${text(row.slug)},${text(row.title)},${text(row.description)},$article$\n${row.body}$article$,${text(row.date)},${text(JSON.stringify(row.tags))}::jsonb,${text(row.readingTime)})`
  })
  writeFileSync(path.join(root, 'netlify/database/migrations', sqlName),
    `-- 由 scripts/import-notes.js 生成：导入 llm-notes 笔记。不会覆盖同栏目同网址的已有文章。\nINSERT INTO blog_posts (id, category, slug, title, description, body, article_date, tags, reading_time) VALUES\n${values.join(',\n')}\nON CONFLICT (category, slug) DO NOTHING;\n`)
}

if (process.argv.includes('--list')) for (const row of rows) console.log(`${row.url} | ${row.title} | ${row.description}`)
console.log(`已导入 ${rows.length} 篇。`)
if (warnings.length) { console.warn(`需要检查：\n${warnings.join('\n')}`); process.exitCode = 1 }
