<script setup lang="ts">
import { computed } from 'vue';
import { site } from '../site';
import { useStatsCode } from '../composables/useStatsCode';
import Container from './layout/Container.vue';

/**
 * 页面骨架的「底部」。
 *
 * 左侧免责声明；右侧二选一：
 * - 后台填了统计代码 → 统计占据原来版权的位置，版权不再渲染；
 * - 没填 → 回退显示版权。
 *
 * 桌面端固定一行、高度与页头对齐（都取 --header-h，再加 1px 上边框）；
 * 放不下时只有统计区自己横滑（右缘渐隐），不撑高页脚、不截断免责声明。
 * 窄屏退化成「免责声明一行 + 统计/版权一行」，高度和旧页脚基本一致。
 */
const hasStatsCode = computed(() => site.config.siteStatsCode.trim().length > 0);
const { scroller, inner, canScroll, atEnd, hasVisible } = useStatsCode(() => site.config.siteStatsCode);
</script>

<template>
  <footer class="mt-auto border-t border-line">
    <Container>
      <div
        class="flex flex-wrap items-center gap-x-8 gap-y-1 py-3 text-caption text-ink-3 md:h-[var(--header-h)] md:flex-nowrap md:py-0"
      >
        <p v-if="site.config.siteDisclaimer" class="basis-full leading-relaxed md:basis-auto md:shrink-0">
          {{ site.config.siteDisclaimer }}
        </p>

        <template v-if="hasStatsCode">
          <div class="relative min-w-0 flex-1">
            <div
              ref="scroller"
              class="stats-scroll overflow-x-auto"
              :class="{ 'stats-fading': canScroll && !atEnd }"
            >
              <!-- 统计代码由 useStatsCode 注入：先节点后脚本，避免计数器占位元素还没进 DOM -->
              <div ref="inner" class="ml-auto flex w-max items-center gap-x-4 whitespace-nowrap" />
            </div>
          </div>
        </template>
        <!-- 代码是纯追踪脚本/隐藏像素时没有可见内容，退回版权，免得右下角空一块 -->
        <p v-if="!hasStatsCode || !hasVisible" class="ml-auto whitespace-nowrap">© {{ site.config.siteName }}</p>
      </div>
    </Container>
  </footer>
</template>

<style scoped>
/* 页脚里不出现横向滚动条，靠右缘渐隐提示还能往右看 */
.stats-scroll {
  scrollbar-width: none;
}

.stats-scroll::-webkit-scrollbar {
  display: none;
}

/*
 * 用 mask 而不是盖一层渐变：全站有深色底，写死白色渐层会在深色主题上露馅。
 * 只淡出内容本身，颜色跟随当前主题。
 */
.stats-fading {
  -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
  mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
}
</style>
