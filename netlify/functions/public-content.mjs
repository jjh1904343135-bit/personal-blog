import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/common'
import { categories } from '../../docs/categories.js'
import { extendMarkdown, slugify } from '../../docs/markdown.js'
import { groupPosts, seriesPosition } from '../../docs/series.js'
import { categoryByKey, escapeHtml, json, metadata, noStore, slugPattern } from '../lib/shared.mjs'
import { database } from '../lib/db.mjs'

const markdown = new MarkdownIt({
  html: false, linkify: true, typographer: true,
  highlight: (code, language) => hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : ''
})
extendMarkdown(markdown)
const canonicalOrigin = 'https://okzu-blog.netlify.app'
// 锚点规则与 VitePress 一致：只取文字与行内代码，重名时依次加 -1、-2。
markdown.renderer.rules.heading_open = (tokens, index, options, env, self) => {
  const level = Number(tokens[index].tag.slice(1)), children = tokens[index + 1]?.children || []
  const base = slugify(children.filter((token) => ['text', 'code_inline'].includes(token.type)).map((token) => token.content).join(''))
  const seen = env.seen || (env.seen = new Set())
  let id = base
  for (let number = 1; seen.has(id); number++) id = `${base}-${number}`
  seen.add(id)
  tokens[index].attrSet('id', id)
  if (level === 2 || level === 3) {
    const label = children.filter((token) => !/^(?:link_|footnote)/.test(token.type))
    ;(env.outline || (env.outline = [])).push({ id, level, html: self.renderInline(label, options, env) })
  }
  return self.renderToken(tokens, index, options)
}
markdown.renderer.rules.link_open = (tokens, index, options, env, self) => {
  if (/^https?:/i.test(tokens[index].attrGet('href') || '')) { tokens[index].attrSet('target', '_blank'); tokens[index].attrSet('rel', 'noreferrer') }
  return self.renderToken(tokens, index, options)
}
const renderImage = markdown.renderer.rules.image
markdown.renderer.rules.image = (tokens, index, ...rest) => { tokens[index].attrSet('loading', 'lazy'); return renderImage(tokens, index, ...rest) }

const clean = (value) => escapeHtml(value)
const shell = (title, description, main, { canonical = '', robots = 'index,follow', active = '' } = {}) => `<!doctype html>
<html lang="zh-CN" class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<script>try{var t=localStorage.getItem('vitepress-theme-appearance');if(t==='light'||(t==='auto'&&!matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.remove('dark')}catch(e){}</script>
<meta name="theme-color" content="#1d2731"><meta name="robots" content="${robots}">
<title>${clean(title)} · ok俎的个人博客</title><meta name="description" content="${clean(description)}">
${canonical ? `<link rel="canonical" href="${clean(canonical)}"><meta property="og:url" content="${clean(canonical)}">` : ''}
<meta property="og:type" content="article"><meta property="og:title" content="${clean(title)}"><meta property="og:description" content="${clean(description)}">
<link rel="icon" href="/images/okzu-avatar.png"><link rel="stylesheet" href="/shared.css"><link rel="stylesheet" href="/remote-content.css">${main.includes('class="katex') ? '<link rel="stylesheet" href="/vendor/katex/katex.min.css">' : ''}</head>
<body><a class="skip" href="#main">跳到正文</a><header class="site-head"><a class="brand" href="/"><img src="/images/okzu-avatar.webp" alt="">ok俎的个人博客</a><button type="button" data-search-open>搜索</button><nav aria-label="主要导航"><a href="/">首页</a>${categories.map((item) => `<a href="${item.path}"${item.key === active ? ' aria-current="true"' : ''}>${clean(item.name)}</a>`).join('')}<a href="/practice">刷题</a><a href="/about">关于我</a></nav><button type="button" data-theme-toggle><span class="to-light">浅色</span><span class="to-dark">深色</span></button></header>
<main id="main">${main}</main><footer class="site-foot">© 2026 ok俎的个人博客</footer><script type="module" src="/remote-site.js"></script></body></html>`

const html = (body, status = 200) => new Response(body, { status, headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } })
const notFound = () => html(shell('文章未找到', '这篇文章不存在或尚未发布。', '<section class="not-found"><h1>这篇文章还没有发布</h1><p>也许地址有误，或者文章已经撤回。</p><a href="/">返回首页</a></section>', { robots: 'noindex' }), 404)
const failed = () => html(shell('暂时无法加载', '网站内容暂时无法加载。', '<section class="not-found"><h1>内容暂时无法加载</h1><p>请稍后刷新重试。</p><a href="/">返回首页</a></section>', { robots: 'noindex' }), 503)

const seriesBlock = (group, posts, id = '') => `<section class="series"${id ? ` id="${id}"` : ''}><div><h2 class="series-name">${clean(group.name)}</h2>${group.description ? `<p class="series-about">${clean(group.description)}</p>` : ''}</div><ol class="series-items">${posts.map((post) => `<li><a href="${post.url}"><span>${clean(post.title)}</span><small>${clean(post.readingTime)}</small></a></li>`).join('')}</ol></section>`

function categoryPage(category, posts) {
  const { groups, singles } = groupPosts(category.key, posts)
  const list = groups.map((group) => seriesBlock(group, group.posts, group.id)).join('') +
    (singles.length ? seriesBlock({ name: groups.length ? '单篇' : '全部文章' }, singles) : '')
  const others = categories.filter((item) => item.key !== category.key).map((item) => `<a href="${item.path}">${clean(item.name)}</a>`).join('')
  return `<div class="category-page"><h1>${clean(category.name)}</h1><p>${clean(category.description)}</p>${list || `<div class="empty"><p>${category.key === 'interviews' ? '这里只放亲身经历的面试复盘，还没有发布。' : '这个栏目还没有文章。'}可以先看看：</p>${others}</div>`}</div>`
}

function articlePage(category, post, body, posts) {
  const env = {}
  const tokens = markdown.parse(body, env)
  // 标题由页面输出，正文开头重复的一级标题不再渲染。
  if (tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1') tokens.splice(0, 3)
  const rendered = markdown.renderer.render(tokens, markdown.options, env)
  const outline = (env.outline || []).map((item) => `<a class="level-${item.level}" href="#${encodeURIComponent(item.id)}">${item.html}</a>`).join('')
  const position = seriesPosition(post.url, posts)
  const siblings = position?.posts || posts.filter((item) => item.key === category.key)
  const parts = siblings.map((item) => `<a href="${item.url}"${item.url === post.url ? ' aria-current="page"' : ''}>${clean(item.title)}</a>`).join('')
  const step = (item, label) => item ? `<a href="${item.url}"><small>${label}</small>${clean(item.title)}</a>` : ''
  return `<div class="reading"><nav class="parts" aria-label="同系列文章"><strong>${clean(position?.name || category.name)}</strong>${parts}</nav>
<article class="article" data-article-url="${post.url}" data-article-title="${clean(post.title)}"><div class="article-context"><p><a href="${category.path}">${clean(category.name)}</a>${position ? `，<a href="${category.path}#${position.id}">${clean(position.name)}</a> 第 ${position.index + 1} 篇，共 ${position.posts.length} 篇` : ''}</p><p><time datetime="${post.date}">${post.date}</time>，${clean(post.readingTime)}</p></div>
<h1>${clean(post.title)}</h1>${outline ? `<details class="outline-mobile"><summary>本文目录</summary>${outline}</details>` : ''}<div class="prose">${rendered}</div>
${position && (position.prev || position.next) ? `<nav class="article-next" aria-label="前后篇">${step(position.prev, '上一篇')}${step(position.next, '下一篇')}</nav>` : ''}</article>
<nav class="outline" aria-label="本文目录">${outline ? `<strong>本页目录</strong>${outline}` : ''}</nav></div>`
}

// 搜索结果里给出命中的那句话，去掉 Markdown 记号。
const excerpt = (text) => String(text || '').replace(/^\S*\n/, '').replace(/!?\[([^\]]*)\]\([^)]*\)?/g, '$1').replace(/\[\^[^\]]*\]/g, '')
  .replace(/\$+|[*`#>|\\]|-{3,}/g, ' ').replace(/\s+/g, ' ').trim()

async function listPosts(db) {
  return db.sql`SELECT id, category, slug, title, description, article_date, tags, reading_time, updated_at FROM blog_posts ORDER BY article_date DESC, published_at DESC`
}

export default async function publicContent(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: noStore })
  const url = new URL(req.url)
  let path
  try { path = decodeURIComponent(url.pathname) } catch { return notFound() }
  try {
    const db = database()
    if (path === '/api/posts') return json((await listPosts(db)).map(metadata))
    if (path === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 100)
      if (!q) return json([])
      const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`
      const rows = await db.sql`SELECT id, category, slug, title, description, article_date, tags, reading_time, updated_at,
        CASE WHEN body ILIKE ${pattern} THEN substring(body from greatest(1, strpos(lower(body), lower(${q}::text)) - 36) for 150) END AS hit
        FROM blog_posts WHERE title ILIKE ${pattern} OR description ILIKE ${pattern} OR body ILIKE ${pattern}
        ORDER BY CASE WHEN title ILIKE ${pattern} THEN 0 WHEN description ILIKE ${pattern} THEN 1 ELSE 2 END, article_date DESC LIMIT 30`
      return json(rows.map((row) => ({ ...metadata(row), excerpt: excerpt(row.hit) })))
    }
    if (path === '/sitemap.xml') {
      const origin = canonicalOrigin
      const rows = await listPosts(db)
      const paths = ['/', '/about', '/practice', ...categories.map((item) => item.path), ...rows.map((row) => metadata(row).url)]
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((item) => `<url><loc>${clean(origin + item)}</loc></url>`).join('')}</urlset>`
      return new Response(sitemap, { headers: { ...noStore, 'Content-Type': 'application/xml; charset=utf-8' } })
    }
    const segments = path.split('/').filter(Boolean)
    const category = categoryByKey.get(segments[0])
    if (!category || segments.length > 2) return notFound()
    if (segments.length === 1) {
      const posts = (await listPosts(db)).map(metadata)
      return html(shell(`${category.name}文章`, category.description, categoryPage(category, posts), { canonical: canonicalOrigin + category.path, active: category.key }))
    }
    const slug = segments[1]
    if (!slugPattern.test(slug)) return notFound()
    const rows = await db.sql`SELECT * FROM blog_posts WHERE category = ${category.key} AND slug = ${slug} LIMIT 1`
    const post = rows[0]
    if (!post) return notFound()
    const item = metadata(post)
    const main = articlePage(category, item, post.body, (await listPosts(db)).map(metadata))
    return html(shell(item.title, item.description, main, { canonical: canonicalOrigin + item.url, active: category.key }))
  } catch (error) {
    console.error('Public content failed', error)
    return failed()
  }
}

export const config = {
  // Netlify reads this statically while bundling; computed paths are not supported here.
  path: [
    '/api/posts', '/api/search', '/sitemap.xml',
    '/algorithms', '/algorithms/', '/algorithms/:slug',
    '/agent', '/agent/', '/agent/:slug',
    '/interviews', '/interviews/', '/interviews/:slug',
    '/deployment', '/deployment/', '/deployment/:slug',
    '/systems', '/systems/', '/systems/:slug',
    '/backend', '/backend/', '/backend/:slug',
  ],
}
