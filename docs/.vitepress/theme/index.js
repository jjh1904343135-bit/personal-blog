import DefaultTheme from 'vitepress/theme'
import 'katex/dist/katex.min.css'
import './style.css'
import HomePage from './components/HomePage.vue'
import ArticleList from './components/ArticleList.vue'
import PracticePage from './components/PracticePage.vue'
import AboutPage from './components/AboutPage.vue'
import BlogLayout from './components/BlogLayout.vue'
import { categories } from '../../categories.js'

export default {
  extends: DefaultTheme,
  Layout: BlogLayout,
  enhanceApp({ app, router }) {
    app.component('HomePage', HomePage)
    app.component('ArticleList', ArticleList)
    app.component('AboutPage', AboutPage)
    app.component('PracticePage', PracticePage)
    // 线上栏目与文章由 Netlify Function 实时返回，必须整页跳转。
    // 走站内路由会显示构建时的旧快照，刚发布的文章还会变成 404。
    if (import.meta.env.VITE_CONTENT_MODE === 'remote' && !import.meta.env.SSR) {
      router.onBeforeRouteChange = (to) => {
        const { pathname } = new URL(to, location.href)
        if (pathname !== location.pathname && categories.some((item) => `${pathname}/`.startsWith(item.path))) {
          location.assign(to)
          return false
        }
      }
    }
  }
}
