// Local-only synthetic visual harness. No production requests or credentials.
import { createServer } from 'vite';
import { createHash } from 'node:crypto';
process.env.VITE_SUPABASE_URL='https://qh-fixture.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY='fixture-publishable-key';
const html=`<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module">import R from '/@react-refresh';R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="/tests/visual/paused-quality/setup.ts"></script></body></html>`;
const server=await createServer({cacheDir:'/tmp/paused-quality-cache-'+createHash('sha256').update(process.cwd()).digest('hex').slice(0,12),server:{host:'127.0.0.1',port:8082,strictPort:true},plugins:[{name:'paused-quality-fixture',configureServer(s){s.middlewares.use((req,res,next)=>{if(!req.url.startsWith('/quality/')&&!/^\/(tv|diaria|admin)(?:\?|$)/.test(req.url))return next();res.setHeader('Content-Type','text/html');res.end(html);});}}]});
await server.listen();console.log('Quality fixture: http://127.0.0.1:8082/quality/tv');
