"""Standalone demo UI checks. Does not claim to exercise IndexedDB or service workers."""
import json, os, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    preview=pathlib.Path(tmp)/'preview.html'
    subprocess.run([sys.executable,str(ROOT/'scripts/build-preview.py'),str(preview)],check=True)
    with sync_playwright() as p:
        opts={'headless': True}
        if os.getenv('MARGIN_CHROMIUM_PATH'): opts['executable_path']=os.environ['MARGIN_CHROMIUM_PATH']
        browser=p.chromium.launch(**opts)
        ctx=browser.new_context(viewport={'width':1440,'height':900},accept_downloads=True)
        page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(preview.read_text(),wait_until='load');page.set_default_timeout(8000)
        expect(page.locator('.balance')).to_contain_text('260,000')
        page.locator('.sidebar [data-tab=settings]').click()
        with page.expect_download() as event:page.get_by_role('button',name='Export JSON backup').click()
        backup=pathlib.Path(tmp)/'sample.json';event.value.save_as(backup)
        state=json.loads(backup.read_text());assert state['demo'] and len(state['entries'])==5
        state['business']['name']='Recovered store';state['demo']=False
        incoming=pathlib.Path(tmp)/'incoming.json';incoming.write_text(json.dumps(state))
        page.locator('#restore').set_input_files(str(incoming))
        expect(page.get_by_role('heading',name='Review your backup')).to_be_visible();expect(page.get_by_text('Recovered store',exact=True)).to_be_visible()
        page.get_by_role('button',name='Cancel restore').click();expect(page.locator('.workspace')).to_contain_text("Ada's Provision Store")
        page.locator('#restore').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{bad'})
        expect(page.get_by_role('alert')).to_contain_text('not valid JSON');expect(page.locator('.workspace')).to_contain_text("Ada's Provision Store")
        page.locator('#restore').set_input_files(str(incoming));expect(page.get_by_role('heading',name='Review your backup')).to_be_visible()
        if os.getenv('MARGIN_RECOVERY_SCREENSHOT'):page.screenshot(path=os.environ['MARGIN_RECOVERY_SCREENSHOT'])
        page.get_by_role('button',name='Restore this backup').click();expect(page.locator('.workspace')).to_contain_text('Recovered store');expect(page.locator('.hero')).to_contain_text('Incomplete data');expect(page.locator('.balance')).to_contain_text('260,000')
        page.locator('.sidebar [data-tab=settings]').click()
        with page.expect_download() as event:page.get_by_role('button',name='Export JSON backup').click()
        event.value.save_as(backup);restored=json.loads(backup.read_text());assert restored['entries']==state['entries'];assert restored['business']['balanceReviewRequired'] is True;assert restored['business']['obligationsComplete'] is False
        mobile=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);m=mobile.new_page();m.set_content(preview.read_text(),wait_until='load')
        m.locator('.mobile-menu summary').click();m.locator('.mobile-nav [data-tab=settings]').click();m.locator('#restore').set_input_files(str(incoming));expect(m.get_by_role('heading',name='Review your backup')).to_be_visible();assert m.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors;browser.close()
        print('PASS: actual standalone UI export, validation, review, cancellation, confirmed restore, decision gating, mobile review layout')
