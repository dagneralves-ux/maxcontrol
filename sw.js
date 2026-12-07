const V='maxcontrol-v2-dagner-ui-42';
const FILES=['dagner-ui/mobile-nav.css?v=2','dagner-ui/mobile-nav.js?v=1','dagner-ui/foundation.css?v=39','dagner-ui/icons.css?v=38','dagner-ui/fonts/tabler-icons.woff2','dagner-ui/rail.css?v=39','dagner-ui/rail.js?v=38','./','index.html','style.css?v=2','dagner-ui/tokens.css?v=38','dagner-ui/maxcontrol.css?v=40','app.js?v=31','logo.png','logo.png?v=23','brand-maxcontrol.webp?v=38','brand-maxcontrol.webp','manifest.json?v=26','icons/icon-192.png?v=23','icons/icon-512.png?v=23','icons/maskable-512.png?v=23','fonts/inter-400.woff','fonts/inter-500.woff','fonts/inter-600.woff','fonts/inter-700.woff','fonts/inter-800.woff'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('maxcontrol-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(V).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r,{ignoreSearch:false}).then(m=>m||caches.match('index.html'))));
});
