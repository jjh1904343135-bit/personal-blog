// 两套渲染共用的 Markdown 扩展：VitePress 静态页与 Netlify Function 线上页。
import { katex } from '@mdit/plugin-katex'
import footnote from 'markdown-it-footnote'
import cjkFriendly from 'markdown-it-cjk-friendly'

// 标题锚点。两边必须一致，否则文章内的跳转会在其中一边失效。
export const slugify = (text) => text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-') || 'section'

export function extendMarkdown(md) {
  // 和 Obsidian 一致：正文里的单个换行就是换行。
  md.set({ breaks: true })
  // 让「**重点。**后面」这种紧跟中文的加粗正常生效。
  md.use(cjkFriendly)
  md.use(footnote)
  md.use(katex, {
    throwOnError: false,
    logger: () => 'ignore',
    // 公式源码里会有 {{ }}，v-pre 防止 Vue 把它当成模板。
    transformer: (html) => html.replace(/^<(span|p)/, '<$1 v-pre')
  })
  // 脚注回跳用普通箭头字符，避免被系统渲染成彩色 emoji。
  md.renderer.rules.footnote_anchor = (tokens, index, options, env, self) => {
    const id = self.rules.footnote_anchor_name(tokens, index, options, env, self)
    const sub = tokens[index].meta.subId > 0 ? `:${tokens[index].meta.subId}` : ''
    return ` <a href="#fnref${id}${sub}" class="footnote-backref" aria-label="回到正文">↑</a>`
  }
}
