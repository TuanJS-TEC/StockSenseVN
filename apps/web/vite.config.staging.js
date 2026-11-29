// Staging next to the live dev server: own port, proxied to the staging API. Run without --host (localhost only).
import base from './vite.config.js';
export default { ...base, server: { ...base.server, port: 5273, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:3200', changeOrigin: true } } } };
