// 线上模式的页面脚本：全文搜索、深浅色切换、记住上次读到哪篇。
// 首页（VitePress）与线上文章页（Netlify Function）共用。
const root = document.documentElement
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const hint = '<p>输入关键词，会同时查标题、摘要和正文。</p>'
let dialog, timer, controller
// 先切分再转义，避免关键词匹配到转义后的字符。
const highlight = (text, query) => {
  const at = text.toLowerCase().indexOf(query.toLowerCase())
  return at < 0 ? escape(text) : `${escape(text.slice(0, at))}<mark>${escape(text.slice(at, at + query.length))}</mark>${escape(text.slice(at + query.length))}`
}

function build() {
  dialog = document.createElement('dialog')
  dialog.className = 'search-dialog'
  dialog.setAttribute('aria-label', '搜索文章')
  dialog.innerHTML = `<form method="dialog"><input type="search" placeholder="搜索笔记" aria-label="搜索关键词" autocomplete="off"><button value="close">关闭</button></form><div class="search-results" aria-live="polite">${hint}</div>`
  document.body.append(dialog)
  const input = dialog.querySelector('input'), results = dialog.querySelector('.search-results')
  dialog.addEventListener('mousedown', (event) => { if (event.target === dialog) dialog.close() })
  dialog.addEventListener('close', () => { controller?.abort(); clearTimeout(timer) })
  dialog.addEventListener('keydown', (event) => {
    const links = [...results.querySelectorAll('a')]
    if (event.key === 'Enter' && event.target === input) { event.preventDefault(); links[0]?.click() }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !links.length) return
    event.preventDefault()
    const next = links.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)
    ;(next < 0 ? input : links[Math.min(next, links.length - 1)]).focus()
  })
  input.addEventListener('input', () => {
    clearTimeout(timer); controller?.abort()
    const query = input.value.trim()
    if (!query) { results.innerHTML = hint; return }
    timer = setTimeout(async () => {
      controller = new AbortController()
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) throw new Error('unavailable')
        const items = await response.json()
        results.innerHTML = items.length
          ? items.map((item) => `<a href="${escape(item.url)}"><strong>${highlight(item.title, query)}</strong><span>${highlight(item.excerpt ? `…${item.excerpt}…` : item.description, query)}</span><small>${escape(item.category)}</small></a>`).join('')
          : '<p>没有找到，换个短一点的关键词试试。</p>'
      } catch (cause) { if (cause.name !== 'AbortError') results.innerHTML = '<p>搜索暂时用不了，请稍后再试。</p>' }
    }, 180)
  })
}
function openSearch() {
  if (!dialog) build()
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('input').select()
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  if (event.target.closest('[data-search-open]')) openSearch()
  if (event.target.closest('[data-theme-toggle]')) {
    const dark = root.classList.toggle('dark')
    try { localStorage.setItem('vitepress-theme-appearance', dark ? 'dark' : 'light') } catch {}
  }
})
window.addEventListener('keydown', (event) => {
  const target = event.target
  const editing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') || (!editing && event.key === '/')) {
    event.preventDefault()
    openSearch()
  }
})

const article = document.querySelector('[data-article-url]')
if (article) {
  try { localStorage.setItem('okzu:last-read', JSON.stringify({ url: article.dataset.articleUrl, title: article.dataset.articleTitle })) } catch {}
}
