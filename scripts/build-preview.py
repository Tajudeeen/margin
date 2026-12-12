"""Bundle the real application for a local, session-only, no-network demo.
The production app still uses IndexedDB and its service worker. No private records should be entered here.
"""
import pathlib, subprocess, tempfile, sys, os, shutil, base64
root=pathlib.Path(__file__).resolve().parents[1]
output=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else root/'margin-preview.html'
local_tsc=root/'node_modules'/'.bin'/('tsc.cmd' if os.name=='nt' else 'tsc')
tsc=str(local_tsc) if local_tsc.exists() else shutil.which('tsc')
if not tsc: raise SystemExit('Install TypeScript with npm install, or make tsc available on PATH.')
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([tsc,'-p',str(root/'tsconfig.preview.json'),'--module','CommonJS','--moduleResolution','Node','--outDir',tmp],check=True,cwd=root)
    modules=[]
    for name in ['engine','assistant','reports','backup','workspace','workflow','draft-guard','financial-view','records-view','savings-view','daily','ui']:
        code=(pathlib.Path(tmp)/(name+'.js')).read_text()
        if name=='ui':
            mark='data:image/svg+xml;base64,'+base64.b64encode((root/'public/icon.svg').read_bytes()).decode('ascii')
            code=code.replace('src="./icon.svg"','src="'+mark+'"')
            code=code.replace("if (remote) {", "if (remote) { throw Error('External AI is disabled in the standalone preview.');")
            code=code.replace('Stored on this device','Session-only preview').replace('Records stay in this browser. Export a backup regularly.','Preview records reset when reopened. Export a backup if needed.').replace('Local workspace','Session-only preview')
            code=code.replace('crypto.randomUUID()',"(crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join(''))")
        modules.append(f'factories["./{name}.js"] = (require,module,exports)=>{{\n{code}\n}};')
    modules.append('''factories["./storage.js"]=(require,module,exports)=>{
const {sample,validateState}=require('./engine.js');let current=sample();
exports.WorkspaceConflict=class WorkspaceConflict extends Error{};
exports.readWorkspace=async()=>structuredClone(current);
exports.writeWorkspace=async(next,expected)=>{if(JSON.stringify(current)!==JSON.stringify(expected))throw new exports.WorkspaceConflict('Preview workspace changed');current=structuredClone(next);};
};''')
    js="const factories=Object.create(null),modules=Object.create(null);function require(name){if(modules[name])return modules[name].exports;const module=modules[name]={exports:{}};if(!factories[name])throw Error('Missing module '+name);factories[name](require,module,module.exports);return module.exports;}\n"+'\n'.join(modules)+"\nrequire('./ui.js').mount(document.querySelector('#app'));"
    css=(root/'public/style.css').read_text()+'''\n.preview-banner{background:#e9ff89;color:#23251a;padding:10px 16px;text-align:center;font:600 12px/1.5 system-ui,sans-serif;position:relative;z-index:20}.preview-banner strong{font-weight:800}.preview-banner+div .sidebar{top:0}#app details:has(button[value="remote"]),.workspace-security,.storage-protection,.backup-reminder,#backup-date{display:none}'''
    output.write_text('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>Margin — interactive preview</title><style>'+css+'</style></head><body><div class="preview-banner"><strong>INTERACTIVE DEMO</strong> · Sample data only · Changes reset when reopened · No real financial information</div><div id="app"></div><script>'+js.replace('</script','<\\/script')+'</script></body></html>',encoding='utf-8')
    print(output)
