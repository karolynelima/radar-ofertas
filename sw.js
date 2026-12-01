// Service worker mínimo: só existe para o site poder ser instalado no celular
// (e aparecer no menu "Compartilhar"). Não guarda nada em cache: os dados vêm sempre frescos.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(
      '<meta charset="utf-8"><meta name="viewport" content="width=device-width"><p style="font-family:sans-serif;padding:24px">Sem internet agora. Abra o Radar de novo quando a conexão voltar.</p>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
  }
});
