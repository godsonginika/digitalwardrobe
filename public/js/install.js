/* Makes the site installable and lets it open without a connection */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); W.installer = e; W.set({ view: W.state.view }); });
addEventListener('appinstalled', () => { W.installer = null; W.set({ view: W.state.view }); });
