<script setup>
// 线上模式的搜索入口，弹窗由 docs/public/remote-site.js 提供，和线上文章页是同一份。
import StickerIcon from './StickerIcon.vue'
</script>

<template>
  <button class="nav-search" type="button" data-search-open aria-label="搜索文章全文"><StickerIcon name="search" />搜索</button>
</template>
