<script setup>
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { data as posts } from '../../../posts.data.js'
import { categories } from '../../../categories.js'
import { groupPosts, recentPosts, seriesOf } from '../../../series.js'
import StickerIcon from './StickerIcon.vue'

const remote = import.meta.env.VITE_CONTENT_MODE === 'remote'
const visiblePosts = ref(remote ? [] : posts)
const loaded = ref(!remote)
const failed = ref(false)
const lastRead = ref(null)

const topics = computed(() => categories.map((item) => ({
  ...item,
  count: visiblePosts.value.filter((post) => post.url.startsWith(item.path)).length,
  groups: groupPosts(item.key, visiblePosts.value).groups
})))
// 有系列的栏目放大展示，其余的收成一行，不让空栏目占掉首屏。
const main = computed(() => topics.value.filter((item) => item.groups.length))
const others = computed(() => topics.value.filter((item) => !item.groups.length))
const recent = computed(() => recentPosts(visiblePosts.value, 6))
const status = (item) => failed.value ? '暂时读不到' : !loaded.value ? '正在读取' : item.count ? `${item.count} 篇` : '还没有文章'

const openSearch = () => document.querySelector('.nav-search, .VPNavBarSearch button')?.click()

onMounted(async () => {
  if (/^#(?:invite_token|recovery_token|confirmation_token|email_change_token)=/.test(window.location.hash)) {
    window.location.replace(`/write/${window.location.hash}`)
    return
  }
  try {
    const saved = JSON.parse(localStorage.getItem('okzu:last-read'))
    if (saved?.title && /^\/[a-z]+\/[^/]/.test(saved.url)) lastRead.value = saved
  } catch {}
  if (!remote) return
  try {
    const response = await fetch('/api/posts', { cache: 'no-store' })
    if (!response.ok) throw new Error('文章列表暂不可用')
    visiblePosts.value = await response.json()
  } catch { failed.value = true }
  finally { loaded.value = true }
})
</script>

<template>
  <div class="home">
    <section class="hero">
      <img class="hero-art" :src="withBase('/images/okzu-cartoon-hero.webp')" alt="" width="1942" height="809" fetchpriority="high">
      <div class="hero-copy">
        <h1>把复杂技术，<br>讲到真正明白。</h1>
        <p>我是 ok俎。学大模型、Agent 和后端时弄懂的东西，都写在这里。</p>
        <div class="hero-actions">
          <button type="button" @click="openSearch"><StickerIcon name="search" />搜索笔记</button>
          <a :href="withBase('/algorithms/llm-learning-map')">从学习地图开始</a>
        </div>
      </div>
    </section>

    <a v-if="lastRead" class="resume" :href="withBase(lastRead.url)"><span>接着读</span><strong>{{ lastRead.title }}</strong><StickerIcon name="arrow" /></a>

    <section class="topics" aria-labelledby="topics-title">
      <h2 id="topics-title">按栏目读</h2>
      <p v-if="failed" class="home-note">文章列表暂时读不到，刷新一下再试。</p>
      <div v-if="main.length" class="topic-main">
        <article v-for="item in main" :key="item.key">
          <a class="topic-head" :href="withBase(item.path)">
            <img :src="withBase(item.image)" :alt="item.imageAlt" width="960" height="600" loading="lazy" decoding="async">
            <h3>{{ item.name }}</h3><span>{{ status(item) }}</span>
          </a>
          <ul>
            <li v-for="group in item.groups" :key="group.id"><a :href="withBase(`${item.path}#${group.id}`)">{{ group.name }}<small>{{ group.posts.length }} 篇</small></a></li>
          </ul>
        </article>
      </div>
      <div class="topic-others">
        <a v-for="item in others" :key="item.key" :href="withBase(item.path)">
          <img :src="withBase(item.image)" alt="" width="960" height="600" loading="lazy" decoding="async">
          <div><h3>{{ item.name }}</h3><span>{{ status(item) }}</span></div>
        </a>
      </div>
    </section>

    <section class="practice-entry" aria-labelledby="practice-title">
      <div><h2 id="practice-title">顺手刷两道题</h2><p>LeetCode Hot 100 按专题排好了。做完记一下掌握程度，下次会告诉你先复习哪几道。</p></div>
      <a :href="withBase('/practice')">打开刷题页</a>
    </section>

    <div class="home-foot">
      <section v-if="recent.length" aria-labelledby="recent-title">
        <h2 id="recent-title">最近更新</h2>
        <ul class="recent">
          <li v-for="post in recent" :key="post.url"><a :href="withBase(post.url)"><strong>{{ seriesOf(post.url)?.name || post.title }}</strong><span>{{ seriesOf(post.url)?.description || post.description }}</span></a></li>
        </ul>
      </section>
      <section class="author">
        <img :src="withBase('/images/okzu-avatar.webp')" alt="ok俎的卡通头像" width="96" height="96" loading="lazy">
        <h2>写笔记的人</h2>
        <p>北京工业大学计算机硕士在读，做 AI Agent 与后端开发。</p>
        <a :href="withBase('/about')">看我的经历和项目</a>
      </section>
    </div>
    <footer class="home-footer">© 2026 ok俎的个人博客</footer>
  </div>
</template>

<style scoped>
.home { --gutter: max(24px, calc((100vw - 1240px) / 2)); }
h1, h2, h3 { font-family: var(--display); font-weight: 400; letter-spacing: 0; }

/* 标题直接写在插画的墙上 */
.hero { position: relative; overflow: hidden; background: var(--wall); }
.hero-art { display: block; width: 100%; height: clamp(520px, 41.6vw, 720px); object-fit: cover; object-position: 70% 50%; }
.hero-copy { position: absolute; top: 0; left: var(--gutter); width: min(500px, 42vw); padding-top: clamp(56px, 6vw, 110px); color: var(--cream); }
.hero h1 { font-size: clamp(2.75rem, 5.2vw, 5rem); line-height: 1.16; white-space: nowrap; }
.hero p { max-width: 24em; margin-top: 20px; font-size: 1.125rem; line-height: 1.75; }
.hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; margin-top: 28px; }
.hero-actions button { display: inline-flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 22px; border-radius: 10px; background: var(--cream); color: #22303c; font-size: 1rem; font-weight: 700; }
.hero-actions button:hover { background: #fff; }
.hero-actions a { padding: 10px 0; font-weight: 700; text-decoration: underline; text-underline-offset: 6px; }
.hero-actions a:hover { text-decoration-thickness: 3px; }
.hero :focus-visible { outline-color: #fff; }
.home svg { width: 20px; height: 20px; flex: none; }

.resume { display: flex; align-items: center; gap: 16px; padding: 16px var(--gutter); background: var(--surface); }
.resume span { flex: none; color: var(--muted); }
.resume strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.resume:hover strong { color: var(--link); }

.topics { padding: 72px var(--gutter) 0; }
.home h2 { font-size: 2.25rem; line-height: 1.3; }
.home-note { margin-top: 12px; color: var(--muted); }
.topic-main { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 40px 36px; margin-top: 28px; }
.topic-head { display: grid; grid-template-columns: 1fr auto; align-items: baseline; }
.topic-head img { grid-column: 1 / -1; width: 100%; height: auto; margin-bottom: 18px; border-radius: 14px; }
.topic-head h3 { font-size: 1.875rem; line-height: 1.3; }
.topic-head span, .topic-others span { color: var(--muted); font-size: .9375rem; }
.topic-head:hover h3, .topic-others a:hover h3 { color: var(--link); }
.topic-main ul { margin-top: 10px; }
.topic-main li a { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--line); line-height: 1.6; }
.topic-main li a:hover { color: var(--link); }
.topic-main small { flex: none; color: var(--muted); font-size: .875rem; }
.topic-others { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px 36px; margin-top: 48px; }
.topic-others a { display: flex; align-items: center; gap: 18px; }
.topic-others img { width: 128px; height: 80px; border-radius: 10px; object-fit: cover; }
.topic-others h3 { font-size: 1.375rem; line-height: 1.4; }

.practice-entry { display: flex; align-items: center; justify-content: space-between; gap: 24px 48px; margin: 72px var(--gutter) 0; padding: 32px 36px; border-radius: 14px; background: var(--surface); }
.practice-entry h2 { font-size: 1.75rem; }
.practice-entry p { margin-top: 6px; color: var(--muted); line-height: 1.75; }
.practice-entry a { flex: none; padding: 12px 22px; border-radius: 10px; background: var(--link); color: var(--bg); font-weight: 700; }
.practice-entry a:hover { background: var(--link-hover); }

.home-foot { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 56px 72px; margin-top: 72px; padding: 72px var(--gutter); background: var(--sunken); }
.recent { margin-top: 20px; }
.recent a { display: grid; gap: 2px; padding: 14px 0; border-top: 1px solid var(--line); }
.recent strong { font-size: 1.0625rem; line-height: 1.6; }
.recent a:hover strong { color: var(--link); }
.recent span { color: var(--muted); font-size: .9375rem; line-height: 1.7; }
.author img { width: 96px; height: 96px; margin-bottom: 20px; border: 4px solid var(--cream); border-radius: 24px; object-fit: cover; }
.author h2 { font-size: 1.625rem; }
.author p { margin: 10px 0 14px; color: var(--muted); line-height: 1.75; }
.author a { color: var(--link); font-weight: 700; text-decoration: underline; text-underline-offset: 5px; }
.home-footer { padding: 24px var(--gutter); background: var(--sunken); color: var(--muted); font-size: .875rem; }

@media (max-width: 1000px) {
  .topic-main, .topic-others { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hero { display: flex; flex-direction: column-reverse; }
  .hero-copy { position: static; width: auto; padding: 44px 24px 0; }
  .hero h1 { font-size: clamp(2.25rem, 11.6vw, 4rem); }
  .hero p { font-size: 1.0625rem; }
  .hero-art { height: clamp(300px, 52vw, 460px); margin-top: 12px; object-position: 73% 100%; -webkit-mask: linear-gradient(transparent, #000 28%); mask: linear-gradient(transparent, #000 28%); }
}
@media (max-width: 760px) {
  .topics { padding-top: 48px; }
  .topic-main, .topic-others, .home-foot { grid-template-columns: minmax(0, 1fr); }
  .practice-entry { flex-direction: column; align-items: flex-start; margin-top: 48px; padding: 24px; }
  .topic-others img { width: 104px; height: 65px; }
  .home-foot { margin-top: 56px; padding-block: 48px; }
}
</style>
