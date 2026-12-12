"""Browser-level checks for the standalone release candidate, not hosted storage."""
import os, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    preview=pathlib.Path(tmp)/'preview.html'
    subprocess.run([sys.executable,str(ROOT/'scripts/build-preview.py'),str(preview)],check=True)
    with sync_playwright() as p:
        opts={'headless':True,'args':['--no-sandbox']}
        if os.getenv('MARGIN_CHROMIUM_PATH'):opts['executable_path']=os.environ['MARGIN_CHROMIUM_PATH']
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={'width':1440,'height':950});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(preview.read_text(),wait_until='load');page.set_default_timeout(8000)
        expect(page.locator('.balance')).to_contain_text('260,000')
        if os.getenv('MARGIN_RC_SCREENSHOT'):page.screenshot(path=os.environ['MARGIN_RC_SCREENSHOT'],full_page=True)
        page.get_by_role('button',name='Record a sale').click();expect(page.locator('#record [name=kind]')).to_have_value('sale');expect(page.locator('#record [name=amount]')).to_be_focused()
        page.locator('#record [name=amount]').fill('0');page.locator('#record [name=note]').fill('Preserve this note')
        page.locator('#record button[type=submit]').click();expect(page.locator('#record .form-error')).to_contain_text('greater than zero');expect(page.locator('#record [name=note]')).to_have_value('Preserve this note')
        page.locator('#record [name=amount]').fill('1000');page.locator('#record [name=cost]').fill('700');page.locator('#record button[type=submit]').click();expect(page.locator('.saved-notice')).to_be_visible()
        page.locator('.sidebar [data-tab=home]').click();expect(page.locator('.balance')).to_contain_text('261,000')
        page.get_by_role('button',name='Record expense').click();expect(page.locator('#record [name=kind]')).to_have_value('expense');expect(page.locator('#record [name=cost]')).to_be_hidden()
        page.locator('.sidebar [data-tab=assistant]').click();page.locator('#assistant-chat [name=question]').fill('Can I restock with 50k?');page.locator('#assistant-chat button').click();expect(page.locator('.assistant-answer')).to_contain_text('50,000');expect(page.locator('.assistant-answer')).to_contain_text('No transaction has been recorded.')
        page.locator('#assistant-chat [name=question]').fill('Tell me what stock to buy');page.locator('#assistant-chat button').click();expect(page.locator('.assistant-answer')).to_contain_text('not supported')
        page.locator('.sidebar [data-tab=home]').click();page.locator('[data-horizon="90"]').click();expect(page.get_by_text('Day 90',exact=True)).to_be_visible();expect(page.get_by_text('Estimated spending capacity · 30 days',exact=True)).to_be_visible()
        page.locator('.sidebar [data-tab=decisions]').click();page.locator('.exploratory-results > summary').click();expect(page.get_by_role('heading',name='90-day decision result')).to_be_visible();page.locator('[data-horizon="7"]').click();expect(page.get_by_role('heading',name='7-day decision result')).to_be_visible()
        mobile=browser.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True);mobile.set_content(preview.read_text(),wait_until='load');expect(mobile.locator('.balance')).to_be_visible();assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        mobile.locator('.phone-nav [data-tab=home]').click();expect(mobile.locator('.phone-nav')).to_be_visible()
        mobile.get_by_role('button',name='Bought stock').click();expect(mobile.locator('#record [name=kind]')).to_have_value('stock');assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors;browser.close()
        print('PASS: dashboard shortcuts, amount focus, invalid entry preservation, successful save and balance update, grounded question routing, unsupported question fallback, 7/90-day horizons, 30-day surplus policy label, mobile layout')
