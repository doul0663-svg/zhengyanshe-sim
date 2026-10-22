// 最小的 service worker:讓瀏覽器認得這是可以安裝的網站應用程式(PWA)。
// 不快取任何內容(看盤資料必須是最新的),所有請求都直接走網路。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {
  /* 直接交給瀏覽器處理 */
});
