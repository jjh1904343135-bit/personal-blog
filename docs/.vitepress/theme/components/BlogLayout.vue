<script setup>
import DefaultTheme from 'vitepress/theme'
import ArticleContext from './ArticleContext.vue'
import BlogSearch from './BlogSearch.vue'

const remote = import.meta.env.VITE_CONTENT_MODE === 'remote'
</script>

<template>
  <DefaultTheme.Layout>
    <template #nav-bar-content-before><BlogSearch v-if="remote" /></template>
    <template #doc-before><ArticleContext /></template>
  </DefaultTheme.Layout>
</template>
