<script setup>
import { computed, onMounted, watch } from 'vue'
import { useData, useRoute, withBase } from 'vitepress'
import { data as posts } from '../../../posts.data.js'
import { categories } from '../../../categories.js'
import { seriesPosition } from '../../../series.js'

const { frontmatter } = useData()
const route = useRoute()
const post = computed(() => posts.find((item) => withBase(item.url) === route.path.replace(/\.html$/, '')))
const category = computed(() => categories.find((item) => item.name === frontmatter.value.category))
const position = computed(() => post.value && seriesPosition(post.value.url, posts))

// 首页「接着读」用，只存在访客自己的浏览器里。
function remember() {
  if (!post.value) return
  try { localStorage.setItem('okzu:last-read', JSON.stringify({ url: post.value.url, title: post.value.title })) } catch {}
}
onMounted(remember)
watch(() => route.path, remember)
</script>

<template>
  <div v-if="category" class="article-context">
    <p><a :href="withBase(category.path)">{{ category.name }}</a><template v-if="position">，<a :href="withBase(`${category.path}#${position.id}`)">{{ position.name }}</a> 第 {{ position.index + 1 }} 篇，共 {{ position.posts.length }} 篇</template></p>
    <p v-if="post">{{ String(post.date).slice(0, 10) }}，{{ post.readingTime }}</p>
  </div>
</template>
