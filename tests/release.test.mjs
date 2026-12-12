import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function worker(){
 const handlers={};const stored=new Map();const requests=[];let claimed=false;
 const scope='https://example.test/margin/';
 const cache={addAll:async paths=>paths.forEach(p=>{assert.equal(p.cache,'reload');stored.set(p.url,'asset:./'+p.url.slice(scope.length));}),match:async req=>stored.get(typeof req==='string'?req:req.url)};
 const context={URL,Request,Set,Promise,self:{registration:{scope},location:{origin:'https://example.test'},clients:{claim:()=>{claimed=true}},addEventListener:(k,h)=>handlers[k]=h},caches:{open:async()=>cache,keys:async()=>['margin-scope:https://example.test/margin/:v9','margin-scope:https://example.test/other/:v9','margin-v9','other-cache'],delete:async k=>requests.push(k)},fetch:async r=>{requests.push(r.url);return 'network'}};
 vm.runInNewContext(read('public/sw.js'),context);
 return {handlers,stored,requests,scope,claimed:()=>claimed};
}
test('canonical shell starts via external module and Next redirects to it',()=>{
 assert.match(read('app/page.tsx'),/redirect\('\/index\.html'\)/);
 assert.match(read('public/index.html'),/src="\.\/boot\.js"/);
 assert.match(read('public/boot.js'),/mount\(root\)/);
 assert.match(read('public/boot.js'),/register\('\.\/sw\.js'\)/);
});
test('service worker caches complete application shell and module imports',async()=>{
 const w=worker();let done;w.handlers.install({waitUntil:p=>done=p});await done;
 for(const [url] of w.stored){const path=url.slice(w.scope.length);assert(existsSync(new URL('../public/'+path,import.meta.url)),path);if(path.endsWith('.js'))for(const m of read('public/'+path).matchAll(/from ['"](\.\/[^'"]+)['"]/g))assert(w.stored.has(new URL(m[1],url).href),m[1]);}
 for(const path of ['index.html','boot.js','style.css','manifest.webmanifest','icon.svg'])assert(w.stored.has(w.scope+path));
 const manifest=JSON.parse(read('public/manifest.webmanifest'));assert(w.stored.has(new URL(manifest.start_url,w.scope).href));
});
test('offline root launch and direct shell use cached assets; API requests bypass cache',async()=>{
 const w=worker();let done;w.handlers.install({waitUntil:p=>done=p});await done;
 let response;const simulate=req=>{response=undefined;w.handlers.fetch({request:req,respondWith:p=>response=p});return response;};
 assert.equal(await simulate({url:w.scope,method:'GET',mode:'navigate'}),'asset:./index.html');
 assert.equal(await simulate({url:w.scope+'index.html',method:'GET',mode:'navigate'}),'asset:./index.html');
 assert.equal(simulate({url:'https://example.test/api/assistant',method:'POST'}),undefined);
 assert.equal(simulate({url:'https://example.test/api/assistant',method:'GET'}),undefined);
});
test('worker activation removes only obsolete Margin caches',async()=>{
 const w=worker();let done;w.handlers.activate({waitUntil:p=>done=p});await done;
 assert.deepEqual(w.requests,['margin-scope:https://example.test/margin/:v9']);assert(w.claimed());
});
test('static shell restricts scripts, network connections and form submission to the intended application',()=>{
 const html=read('public/index.html');assert.match(html,/http-equiv="Content-Security-Policy"/);assert.match(html,/default-src 'none'/);assert.match(html,/script-src 'self';/);assert.match(html,/connect-src 'self';/);assert.match(html,/form-action 'none'/);assert.match(html,/name="referrer" content="no-referrer"/);
});
test('Next hosting adds security headers and revalidates the service worker',async()=>{
 const {default:config}=await import('../next.config.mjs');const headers=await config.headers();const common=headers.find(x=>x.source==='/:path*').headers;assert(common.some(h=>h.key==='X-Content-Type-Options'&&h.value==='nosniff'));assert(common.some(h=>h.key==='X-Frame-Options'&&h.value==='DENY'));assert(headers.find(x=>x.source==='/sw.js').headers.some(h=>h.key==='Cache-Control'&&h.value.includes('no-cache')));
});

test('experimental external AI is explicitly disabled unless opted in by server operator',()=>{
 const route=read('app/api/assistant/route.ts');
 assert(route.indexOf("MARGIN_AI_ENABLE_RESTRICTED_TESTING!=='true'")>=0);
 const post=route.slice(route.indexOf('export async function POST'));assert(post.indexOf("MARGIN_AI_ENABLE_RESTRICTED_TESTING!=='true'")<post.indexOf('await takeQuota()'));assert(post.indexOf('await takeQuota()')<post.indexOf('await fetch(target'));
 assert.match(read('.env.example'),/^MARGIN_AI_ENABLE_RESTRICTED_TESTING=false$/m);
 assert.match(route,/providerSize>65536/);
});


test('Next assistant route imports the compiled ESM module with resolvable JS dependencies',()=>{
 assert.match(read('app/api/assistant/route.ts'),/public\/modules\/assistant\.js/);
 assert(existsSync(new URL('../public/modules/engine.js',import.meta.url)));
});


test('Vercel uses locked dependencies and the tested Next.js build',()=>{
 const config=JSON.parse(read('vercel.json'));const pkg=JSON.parse(read('package.json'));const lock=JSON.parse(read('package-lock.json'));
 assert.equal(config.framework,'nextjs');assert.equal(config.installCommand,'npm ci --no-audit --no-fund');assert.equal(config.buildCommand,'npm run build');assert.equal(pkg.engines.node,'22.x');assert.equal(lock.packages[''].engines.node,'22.x');
});

test('offline updates ask users to reopen all tabs rather than force activation mid-session',()=>{
 assert.match(read('public/boot.js'),/registration\.waiting/);assert.match(read('public/index.html'),/close all Margin tabs/);assert.match(read('public/boot.js'),/update.hidden = state !== 'update'/);assert.doesNotMatch(read('public/sw.js'),/skipWaiting\s*\(/);
});


test('brand mark, launch screen and footer ship in the real shell and preview',()=>{
 const ui=read('src/ui.ts'),html=read('public/index.html'),icon=read('public/icon.svg');
 assert.match(icon,/viewBox="0 0 192 192"/);assert.match(html,/class="launch-screen"/);assert.match(ui,/class="launch-screen"/);assert.match(ui,/class="product-footer"/);assert.match(ui,/aria-label="Product shortcuts"/);assert.match(ui,/github.com\/Tajudeeen\/margin\/issues/);assert.match(read('scripts/build-preview.py'),/data:image\/svg\+xml;base64,/);assert.match(read('README.md'),/https:\/\/exploremargin\.vercel\.app/);
});


test('launch waits at least 1.5 seconds and until storage is ready',()=>{
 for(const path of ['src/ui.ts','public/modules/ui.js']){const source=read(path);assert.match(source,/setTimeout\(resolve,\s*1500\)/);assert.match(source,/Promise\.all\(\[minimumLaunch,\s*workspaceReady\]\)\.then\(render\)/);}
});


test('shared palette, labelled settings and mobile disclosure navigation',()=>{
 const ui=read('src/ui.ts'),css=read('public/style.css');
 assert.doesNotMatch(ui,/class="settings-shortcut"/);assert.doesNotMatch(css,/\.settings-shortcut\{/);assert.doesNotMatch(ui,/class="avatar"/);assert.match(ui,/<details class="mobile-menu">/);assert.match(ui,/key\s*!==\s*'Escape'/);assert.match(css,/\.hero\{background:var\(--margin-gradient\)/);assert.match(css,/\.launch-screen\{[^}]*background:var\(--margin-gradient\)/);assert.match(css,/\.product-footer\{[^}]*background:var\(--margin-gradient\)/);
});


test('phone navigation remains visible and accessible while larger screens keep their own navigation',()=>{
 const ui=read('src/ui.ts'),css=read('public/style.css');assert.match(ui,/class="phone-nav" aria-label="Phone navigation"/);assert.match(css,/\.phone-nav\{display:none\}/);assert.match(css,/\.phone-nav\{position:fixed/);assert.match(css,/env\(safe-area-inset-bottom/);
});


test('simple onboarding defers assumptions without assuming a zero reserve',()=>{
 const ui=read('src/ui.ts'),engine=read('src/engine.ts');const setup =ui.slice(ui.indexOf('const setup ='),ui.indexOf('const assistantPanel ='));assert.match(setup,/Business name/);assert.match(setup,/Cash in hand/);assert.doesNotMatch(setup,/field\('Minimum emergency reserve/);assert.match(ui,/reserveReviewed:\s*false/);assert.match(engine,/b\.reserveReviewed\s*===\s*false/);assert.match(ui,/class="guided-tasks"/);
});
