/* 3D 地球 · Service Worker —— 已停用，本文件只负责自我清理
 *
 * 为什么保留这个文件而不是删掉：
 *   页面的注册代码里会先调 reg.update()、再 unregister()。如果本文件直接删掉，
 *   update() 会取到 404，某些实现下旧 SW 会因脚本获取失败而残留更久。
 *   留一个"装上来就卸载自己"的版本最稳：它一旦被装上，
 *   立即清空所有缓存、注销自己、并让页面重载到不受 SW 控制的版本。
 *
 * 原来出问题的原因（留作记录）：
 *   fetch 用的是 cache-first —— caches.match 命中就直接返回、永不回网络，
 *   缓存名又是写死的 'globe-v1'。于是第一次访问装进缓存后，
 *   之后每次普通刷新都拿到旧文件，只有 Ctrl+F5 才能看到新版。
 */

self.addEventListener('install', () => {
  // 不预缓存任何东西，直接进入等待态并立刻接管
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // 1) 清空所有缓存（旧版本的 globe-v1 等）
    if (self.caches && caches.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    // 2) 注销自己
    try { await self.registration.unregister(); } catch (err) { /* 忽略 */ }
    // 3) 让所有受控页面重新加载，从此脱离 SW 控制
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const c of clients) {
        try { c.navigate(c.url); } catch (err) { /* 忽略 */ }
      }
    } catch (err) { /* 忽略 */ }
  })());
});

// 不拦截任何请求 —— 全部直接走网络
self.addEventListener('fetch', () => { /* no-op：交给浏览器默认处理 */ });
