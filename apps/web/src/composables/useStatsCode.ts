import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

/**
 * 把后台填的统计代码挂到页脚右侧。
 *
 * 为什么不用 v-html：浏览器不会执行 innerHTML 里的 <script>，统计脚本必须重新
 * createElement 再插入才会跑。顺序也要保住：先把非脚本节点放进 DOM（计数器常见
 * 的空 <span> 得先存在），再按原顺序重建 <script>；外链等 load 完再放下一个，
 * 避免后一个内联脚本用到前一个还没建立的全局变量。
 *
 * 不假设具体服务商：busuanzi、51.la、百度统计或自定义代码都走同一套。
 * 只负责“执行”，不替代码加分隔符或额外样式，避免破坏各家自己的挂件结构。
 */
export function useStatsCode(source: () => string) {
  const scroller = ref<HTMLElement | null>(null);
  const inner = ref<HTMLElement | null>(null);
  /** 内容比可视区宽：需要横滑提示 */
  const canScroll = ref(false);
  /** 已经滚到最右：不再显示渐隐 */
  const atEnd = ref(false);
  /**
   * 注入后有没有真正的可见内容（计数器文字、挂件图片等）。
   * 纯追踪脚本、隐藏 div、1px 像素这类不算，页脚回退显示版权。
   */
  const hasVisible = ref(false);

  /** 每次重新挂载自增；旧的一串脚本发现 token 变了就停下 */
  let runToken = 0;
  let observer: ResizeObserver | null = null;
  let mutation: MutationObserver | null = null;
  /** 已经挂了 scroll / ResizeObserver 的滚动容器；配置晚到时要重新绑 */
  let boundEl: HTMLElement | null = null;

  /** 用 Range 量 host 的实际渲染矩形：隐藏元素、display:none、空文本都不会产生矩形 */
  function hasVisibleContent(host: HTMLElement): boolean {
    const range = document.createRange();
    range.selectNodeContents(host);
    return Array.from(range.getClientRects()).some((rect) => rect.width >= 2 && rect.height >= 2);
  }

  function measure(): void {
    const el = scroller.value;
    const host = inner.value;
    hasVisible.value = host ? hasVisibleContent(host) : false;
    if (!el) return;
    canScroll.value = el.scrollWidth > el.clientWidth + 1;
    atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
  }

  function bind(): void {
    const el = scroller.value;
    if (el === boundEl) {
      if (el && inner.value) {
        observer?.observe(inner.value);
        mutation?.observe(inner.value, { childList: true, subtree: true, characterData: true });
      }
      return;
    }
    boundEl?.removeEventListener('scroll', measure);
    observer?.disconnect();
    mutation?.disconnect();
    boundEl = el;
    if (!el) return;
    el.addEventListener('scroll', measure, { passive: true });
    observer = new ResizeObserver(measure);
    observer.observe(el);
    mutation = new MutationObserver(measure);
    if (inner.value) {
      observer.observe(inner.value);
      // 计数器的数字通常是脚本异步写进来的，DOM 一变就重新判断有没有内容
      mutation.observe(inner.value, { childList: true, subtree: true, characterData: true });
    }
    measure();
  }

  function runScript(host: HTMLElement, source: HTMLScriptElement, token: number): Promise<void> {
    return new Promise((resolve) => {
      if (token !== runToken) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      for (const attr of Array.from(source.attributes)) {
        script.setAttribute(attr.name, attr.value);
      }
      // 内联脚本 append 时同步执行；外链等 load/error 再继续，保住代码里的先后依赖
      if (!source.getAttribute('src')) {
        script.text = source.text;
        host.appendChild(script);
        resolve();
        return;
      }
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => resolve(), { once: true });
      host.appendChild(script);
    });
  }

  async function mount(html: string): Promise<void> {
    const host = inner.value;
    if (!host) return;
    const token = ++runToken;
    host.replaceChildren();
    hasVisible.value = false;
    canScroll.value = false;
    atEnd.value = true;

    const code = html.trim();
    bind();
    if (!code) return;

    // 用 <template> 而不是 DOMParser：DOMParser 会把代码开头的 <script> 挪进 <head>，
    // 只取 body 就会漏掉脚本（busuanzi 的片段正是脚本在前）。
    const template = document.createElement('template');
    template.innerHTML = code;
    // 先把脚本摘出来，剩下的节点原样进 DOM；否则搬过去的 <script> 也不会执行
    const scripts = Array.from(template.content.querySelectorAll('script'));
    for (const script of scripts) script.remove();
    host.append(template.content);

    for (const script of scripts) {
      if (token !== runToken) return;
      await runScript(host, script, token);
    }

    // 脚本可能改了文案/插了节点，等这一轮渲染完再量宽度
    await nextTick();
    if (token === runToken) measure();
  }

  watch(source, (code) => {
    void nextTick(() => mount(code ?? ''));
  });

  onMounted(() => {
    void mount(source());
  });

  onBeforeUnmount(() => {
    runToken += 1;
    observer?.disconnect();
    mutation?.disconnect();
    mutation = null;
    hasVisible.value = false;
    observer = null;
    scroller.value?.removeEventListener('scroll', measure);
    boundEl?.removeEventListener('scroll', measure);
    boundEl = null;
  });

  return { scroller, inner, canScroll, atEnd, hasVisible };
}
