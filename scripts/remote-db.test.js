import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { NetlifyDB } from '@netlify/database-dev'
import publicContent from '../netlify/functions/public-content.mjs'
import { createDraft, saveDraft, publish } from '../netlify/functions/write-api.mjs'
import { database, closeDatabase } from '../netlify/lib/db.mjs'

test('remote content starts with legacy URLs and publishes a draft without rebuild', async () => {
  const local = new NetlifyDB()
  const connection = await local.start()
  process.env.NETLIFY_DB_URL = connection
  try {
    await local.applyMigrations('./netlify/database/migrations')
    const request = (path) => publicContent(new Request(`https://example.test${path}`))
    let response = await request('/api/posts')
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0')
    const posts = await response.json()
    // 4 篇原有文章 + 104 篇导入的笔记
    const total = 108
    assert.equal(posts.length, total)
    assert.ok(posts.some((post) => post.url === '/systems/url-to-page'))
    response = await request('/systems/url-to-page')
    assert.equal(response.status, 200)
    assert.match(await response.text(), /<h1>在地址栏按下回车后，到底发生了什么？<\/h1>/)
    response = await request('/api/search?q=DNS')
    assert.ok((await response.json()).some((post) => post.url === '/systems/url-to-page'))
    const hits = await (await request('/api/search?q=' + encodeURIComponent('投机解码'))).json()
    assert.ok(hits.length > 3 && hits.some((post) => post.excerpt.includes('投机解码')), 'search shows the matching sentence')
    assert.ok(hits.every((post) => !('hit' in post) && !('body' in post)))
    response = await request('/interviews/')
    assert.match(await response.text(), /还没有发布/)

    // 系列目录、阅读位置、公式、脚注和站内链接
    const agent = await (await request('/agent/')).text()
    assert.match(agent, /id="agentic-patterns"/)
    assert.ok(agent.indexOf('/agent/adp-02-routing') < agent.indexOf('/agent/adp-10-mcp'), 'series keep reading order')
    const attention = await (await request('/algorithms/self-attention')).text()
    assert.match(attention, /第 1 篇，共 7 篇/)
    assert.match(attention, /class="katex/)
    assert.match(attention, /vendor\/katex\/katex\.min\.css/)
    assert.equal(attention.match(/<h1>/g).length, 1)
    assert.match(await (await request('/algorithms/fineweb-04-extraction')).text(), /class="footnotes"/)
    const urls = new Set(posts.map((post) => post.url))
    const problems = []
    const pages = new Map()
    for (const url of urls) pages.set(url, await (await request(url)).text())
    const ids = new Map([...pages].map(([url, page]) => [url, new Set([...page.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]))]))
    for (const [url, page] of pages) {
      const prose = page.slice(page.indexOf('<div class="prose">'))
      if (/katex-error|\[\[[^\]\n]{2,}\]\]/.test(prose.replace(/<pre>[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>|<annotation[\s\S]*?<\/annotation>|<span class="katex[\s\S]*?<\/span>/g, ''))) problems.push(`${url}: 未渲染的公式或双链`)
      for (const [, href] of prose.matchAll(/<a href="((?:\/(?:algorithms|agent|deployment|systems|backend|interviews)\/|#)[^"]*)"/g)) {
        const [path, hash] = href.split('#')
        if (path && !path.endsWith('/') && !urls.has(path)) problems.push(`${url}: 链接失效 ${href}`)
        else if (hash && !path.endsWith('/') && !ids.get(path || url).has(decodeURIComponent(hash))) problems.push(`${url}: 锚点失效 ${decodeURIComponent(href)}`)
      }
      for (const [, src] of prose.matchAll(/<img src="(\/images\/[^"]+)"/g)) if (!existsSync(new URL(`../docs/public${src}`, import.meta.url))) problems.push(`${url}: 图片缺失 ${src}`)
    }
    assert.deepEqual(problems, [])

    const data = { key: 'backend', slug: 'redis-notes', title: 'Redis 笔记', description: '缓存复盘', body: '# Redis 笔记\n\n缓存击穿', date: '2026-10-21', tags: ['Redis'], readingTime: '约 3 分钟' }
    const draft = await createDraft(database(), data)
    assert.equal((await (await request('/api/posts')).json()).length, total, 'draft must stay private')
    await assert.rejects(saveDraft(database(), draft.id, { ...data, expectedVersion: '00000000-0000-0000-0000-000000000000' }), /草稿已在其他窗口更新/)
    const saved = await saveDraft(database(), draft.id, { ...data, description: '更新的摘要', expectedVersion: draft.version })
    assert.notEqual(saved.version, draft.version)
    const published = await publish(database(), draft.id, saved.version)
    assert.equal(published.url, '/backend/redis-notes')
    assert.equal((await (await request('/api/posts')).json()).length, total + 1)
    assert.match(await (await request(published.url)).text(), /缓存击穿/)
    assert.match(await (await request('/sitemap.xml')).text(), /backend\/redis-notes/)

    const change = await createDraft(database(), { postId: published.postId })
    await saveDraft(database(), change.id, { ...data, body: '# Redis 笔记\n\n未发布变更', expectedVersion: change.version })
    assert.doesNotMatch(await (await request(published.url)).text(), /未发布变更/)
  } finally {
    await closeDatabase()
    await local.stop()
    delete process.env.NETLIFY_DB_URL
  }
})
