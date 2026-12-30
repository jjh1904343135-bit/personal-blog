<script setup>
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { data as posts } from '../../../posts.data.js'
import { categories } from '../../../categories.js'
import { groupPosts } from '../../../series.js'

const props = defineProps({ category: { type: String, required: true } })
const current = computed(() => categories.find((item) => item.name === props.category))
const grouped = computed(() => groupPosts(current.value.key, posts))
const alternatives = computed(() => categories.filter((item) => item.name !== props.category && posts.some((post) => post.category === item.name)))
</script>

<template>
  <div class="category-article-list">
    <section v-for="group in grouped.groups" :id="group.id" :key="group.id" class="series">
      <div><h2 class="series-name">{{ group.name }}</h2><p class="series-about">{{ group.description }}</p></div>
      <ol class="series-items">
        <li v-for="post in group.posts" :key="post.url"><a :href="withBase(post.url)"><span>{{ post.title }}</span><small>{{ post.readingTime }}</small></a></li>
      </ol>
    </section>
    <section v-if="grouped.singles.length" class="series">
      <div><h2 class="series-name">{{ grouped.groups.length ? '单篇' : '全部文章' }}</h2></div>
      <ul class="series-items is-loose">
        <li v-for="post in grouped.singles" :key="post.url"><a :href="withBase(post.url)"><span>{{ post.title }}</span><small>{{ post.readingTime }}</small></a></li>
      </ul>
    </section>
    <div v-if="!grouped.groups.length && !grouped.singles.length" class="category-empty">
      <p>{{ category === '面经' ? '这里只放亲身经历的面试复盘，还没有发布。' : '这个栏目还没有文章。' }}可以先看看：</p>
      <a v-for="item in alternatives" :key="item.key" :href="withBase(item.path)">{{ item.name }}</a>
    </div>
  </div>
</template>
