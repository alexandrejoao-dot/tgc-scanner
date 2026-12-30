// Só notificações: não há cache, para a app publicada ser sempre a que abre.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let m = {};
  try{ m = e.data.json(); }catch{ /* mostra o texto por omissão */ }
  e.waitUntil(self.registration.showNotification(m.titulo || "TCG Portfolio", {
    body: m.texto || "Tens alertas novos.",
    icon: "/icons/icon-192.png",
    tag: "alertas",
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [janela] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if(!janela) return self.clients.openWindow("/#alertas");
    janela.postMessage("abrir-alertas");
    return janela.focus();
  })());
});
