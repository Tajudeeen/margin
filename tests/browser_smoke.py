"""Exercise the actual static application with Chromium (not a mocked DOM)."""
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
PORT = 8766
URL = os.environ.get('MARGIN_TEST_URL', f'http://127.0.0.1:{PORT}/index.html')
server = None if os.environ.get('MARGIN_TEST_URL') else subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', str(ROOT/'public')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try:
            with urlopen(URL, timeout=1) as r:
                if r.status == 200: break
        except OSError:
            time.sleep(.1)
    else: raise RuntimeError('Preview server failed to start')
    with sync_playwright() as p:
        opts = {'headless': True}
        if os.getenv('MARGIN_CHROMIUM_PATH'):
            opts['executable_path'] = os.environ['MARGIN_CHROMIUM_PATH']
        browser = p.chromium.launch(**opts)
        context = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(8000)
        started = time.monotonic()
        page.goto(URL, timeout=10000)
        expect(page.locator('.launch-screen')).to_be_visible()
        expect(page.get_by_role('heading', name='Know before you spend.')).to_be_visible()
        assert time.monotonic() - started >= 1.45, 'Splash dismissed before minimum display duration'
        expect(page.locator('#restore-password')).to_be_hidden()
        page.locator('.restore-box summary').click()
        expect(page.locator('#restore-password')).to_be_visible()
        page.locator('#trial').press('End')
        expect(page.locator('#trial-result')).to_contain_text('48,250.00 over')
        page.get_by_role('button', name='Explore sample business').click()
        expect(page.locator('.capacity-value')).to_contain_text('101,750.00')
        expect(page.locator('.balance')).to_contain_text('260,000')
        expect(page.locator('.sidebar .brand-mark')).to_be_visible()
        expect(page.locator('.launch-screen')).to_have_count(0)
        expect(page.locator('.product-footer')).to_be_visible()
        page.locator('.product-footer [data-tab=records]').click()
        expect(page.get_by_role('heading',name='Close the day')).to_be_visible()
        page.locator('.product-footer [data-tab=home]').click()
        expect(page.locator('.balance')).to_contain_text('260,000')
        for days in (7,90,30):
            page.locator(f'[data-horizon="{days}"]').click()
            expect(page.locator('.runway strong')).to_have_text(f'≥ {days} days')
        def nav(name):
            page.locator(f'.sidebar [data-tab={name}]').click()
        # Footer must follow page content, not remain attached to the viewport.
        for width,height in ((1440,900),(768,800),(360,800)):
            page.set_viewport_size({'width':width,'height':height})
            if width <= 680:
                page.locator('.phone-nav [data-tab=records]').click()
            elif width <= 900:
                page.locator('.mobile-menu summary').click()
                page.locator('.mobile-nav [data-tab=records]').click()
            else:
                nav('records')
            footer=page.locator('.shell main > .product-footer')
            expect(footer).to_have_css('position','static')
            page.evaluate('window.scrollTo(0,0)')
            expect(footer).not_to_be_in_viewport()
            page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
            expect(footer.locator('.footer-bottom')).to_be_in_viewport()
            if width <= 680:
                expect(page.locator('.phone-nav')).to_have_css('position','fixed')
                expect(page.locator('.phone-nav')).to_be_in_viewport()
                assert page.evaluate("document.querySelector('.product-footer').getBoundingClientRect().bottom <= document.querySelector('.phone-nav').getBoundingClientRect().top"), 'Footer covered by phone navigation'
            page.evaluate('window.scrollTo(0,0)')
            expect(footer).not_to_be_in_viewport()
        # On a very tall viewport, the footer is pushed to the lower edge
        # rather than directly following a short page's content.
        page.set_viewport_size({'width':1440,'height':2400})
        nav('decisions')
        assert page.evaluate("""() => {const main=document.querySelector('.shell main'), footer=main.querySelector('.product-footer');return Math.abs(main.getBoundingClientRect().bottom-footer.getBoundingClientRect().bottom-parseFloat(getComputedStyle(main).paddingBottom))<2}"""), 'Footer is not at end of main'
        page.set_viewport_size({'width':1440,'height':900})
        nav('records')
        page.locator('#record [name=amount]').fill('1234')
        page.locator('#record [name=cost]').fill('500')
        page.locator('#record [name=note]').fill('Browser test sale')
        page.locator('#record button[type=submit]').click()
        expect(page.get_by_text('Browser test sale', exact=True)).to_be_visible()
        page.locator('#record-filter [name=query]').fill('Browser test sale')
        page.get_by_role('button', name='Apply filters').click()
        expect(page.locator('.transaction .amount-in').filter(has_text='1,234')).to_be_visible()
        expect(page.get_by_text('Weekend sales', exact=True)).to_have_count(0)
        page.locator('[data-clear-filter]').click()
        expect(page.get_by_text('Weekend sales', exact=True)).to_be_visible()
        page.reload()
        expect(page.locator('.balance')).to_contain_text('261,234')
        # Same-context tab shares IndexedDB. Save in the first tab, then remove stale advice in the second.
        stale = context.new_page()
        stale.goto(URL)
        expect(stale.locator('.balance')).to_contain_text('261,234')
        stale.locator('.sidebar [data-tab=decisions]').click()
        stale.locator('#simulation [name=purchase]').fill('50000')
        stale.get_by_role('button', name='Check affordability').click()
        expect(stale.locator('.decision-result')).to_contain_text('Within')
        nav('reserves')
        page.locator('#reserve [name=reserve]').fill('200000')
        page.locator('#reserve button').click()
        expect(page.locator('.reservehero .balance')).to_contain_text('200,000')
        expect(stale.get_by_role('alert')).to_contain_text('changed in another tab')
        expect(stale.locator('.decision-result')).to_have_count(0)
        stale.get_by_role('button',name='Reload workspace').click()
        stale.locator('.sidebar [data-tab=decisions]').click()
        stale.locator('#simulation [name=purchase]').fill('50000')
        stale.get_by_role('button',name='Check affordability').click()
        expect(stale.locator('.decision-result')).to_contain_text('Would go below')
        stale.close()
        page.locator('#reserve [name=reserve]').fill('81000')
        page.locator('#reserve button').click()
        expect(page.locator('.reservehero .balance')).to_contain_text('81,000')
        nav('decisions')
        page.locator('#simulation [name=purchase]').fill('200000')
        page.get_by_role('button', name='Check affordability').click()
        expect(page.locator('.decision-result')).to_contain_text('Would go below')
        # A lenient custom scenario cannot override the standard recommendation.
        page.locator('.scenario-options summary').click()
        page.locator('#simulation [name=drop]').fill('0')
        page.locator('#simulation [name=rise]').fill('0')
        page.get_by_role('button',name='Check affordability').click()
        page.locator('.exploratory-results > summary').click()
        page.locator('.exploratory-results [data-horizon="7"]').click()
        expect(page.locator('.decision-result')).to_contain_text('Would go below')
        page.locator('#simulation [name=purchase]').fill('50000')
        page.locator('.exploratory-results [data-horizon="90"]').click()
        expect(page.locator('#simulation [name=purchase]')).to_have_value('50000')
        expect(page.locator('#simulation-pending')).to_be_visible()
        page.get_by_role('button',name='Check affordability').click()
        expect(page.locator('#simulation-pending')).to_be_hidden()
        nav('home')
        page.get_by_role('button',name='Review payments').click()
        expect(page.locator('#payment-f')).to_be_in_viewport()
        page.locator('#payment-f summary').click()
        expect(page.locator('#pay-f select')).to_have_value('')
        # Do not actually pay this sample obligation; test input preservation instead.
        page.locator('#pay-f select').select_option('expense')
        page.once('dialog',lambda dialog: dialog.dismiss())
        nav('home')
        expect(page.locator('#pay-f select')).to_have_value('expense')
        page.once('dialog',lambda dialog: dialog.accept())
        nav('home')
        expect(page.locator('.balance')).to_be_visible()
        nav('reserves')
        page.locator('#goal-create [name=name]').fill('Expansion')
        page.locator('#goal-create [name=target]').fill('50000')
        page.get_by_role('button', name='Create goal').click()
        expect(page.get_by_role('heading', name='Expansion')).to_be_visible()
        page.locator('.goal-card form').first.locator('[name=amount]').fill('1000')
        page.once('dialog',lambda dialog:dialog.dismiss())
        with page.expect_event('dialog') as preview:
            page.get_by_role('button', name='Put money aside').click()
        assert 'Operating cash left' in preview.value.message
        expect(page.locator('.goal-card .big')).to_contain_text('0.00')
        page.once('dialog',lambda dialog:dialog.accept())
        page.get_by_role('button', name='Put money aside').click()
        expect(page.locator('.goal-card .big')).to_contain_text('1,000')
        nav('settings')
        with page.expect_download() as d:
            page.get_by_role('button', name='Export JSON backup').click()
        with tempfile.TemporaryDirectory() as tmp:
            backup = Path(tmp)/'margin.json'
            d.value.save_as(backup)
            assert backup.stat().st_size > 0
            page.locator('#restore').set_input_files(str(backup))
            expect(page.get_by_role('heading', name='Review your backup')).to_be_visible()
            page.get_by_role('button', name='Cancel restore').click()
            expect(page.locator('#restore')).to_be_visible()
            page.locator('#restore').set_input_files(str(backup))
            expect(page.get_by_role('heading', name='Review your backup')).to_be_visible()
            page.get_by_role('button', name='Restore this backup').click()
            expect(page.locator('.balance')).to_contain_text('261,234')
            expect(page.get_by_role('alert')).to_have_count(0)
        # Exercise actual browser Web Crypto, not only the Node unit tests.
        nav('settings')
        passphrase='test-only backup passphrase 2026'
        page.locator('#encrypted-export [name=password]').fill(passphrase)
        with page.expect_download() as event:
            page.get_by_role('button', name='Export encrypted backup').click()
        with tempfile.TemporaryDirectory() as tmp:
            encrypted=Path(tmp)/'encrypted.json';event.value.save_as(encrypted)
            payload=encrypted.read_text();assert 'margin-encrypted-v1' in payload and "Ada's Provision Store" not in payload and 'openingCash' not in payload
            page.locator('#restore-password').fill('wrong password for tests')
            page.locator('#restore').set_input_files(str(encrypted))
            expect(page.get_by_role('alert')).to_contain_text('Incorrect backup passphrase or damaged')
            page.locator('#restore-password').fill(passphrase)
            page.locator('#restore').set_input_files(str(encrypted))
            expect(page.get_by_role('heading',name='Review your backup')).to_be_visible()
            page.get_by_role('button',name='Restore this backup').click()
            expect(page.locator('.balance')).to_contain_text('261,234')
        page.evaluate('navigator.serviceWorker.ready')
        expect(page.locator('#offline-status')).to_contain_text('Offline application ready')
        context.set_offline(True)
        page.reload()
        expect(page.locator('.balance')).to_contain_text('261,234')
        page.goto(URL.removesuffix('index.html'))
        expect(page.locator('.balance')).to_contain_text('261,234')
        context.set_offline(False)
        mobile = browser.new_context(viewport={'width': 360, 'height': 800}, is_mobile=True, has_touch=True)
        m = mobile.new_page()
        m.goto(URL)
        expect(m.get_by_role('heading', name='Know before you spend.')).to_be_visible()
        m.get_by_role('button', name='Start my business').click()
        m.locator('#setup [name=name]').fill('Test kiosk')
        m.locator('#setup [name=cash]').fill('10000')
        m.locator('#setup [name=bank]').fill('20000')
        expect(m.locator('#setup [name=reserve]')).to_have_count(0)
        expect(m.locator('#setup [name=dailyReceipts]')).to_have_count(0)
        m.get_by_role('button', name='Create business').click()
        expect(m.locator('.balance')).to_contain_text('30,000')
        expect(m.locator('.hero')).to_contain_text('Not set')
        m.get_by_role('button',name='Choose emergency money →').click()
        expect(m.locator('#reserve [name=reserve]')).to_have_value('')
        m.locator('#reserve [name=reserve]').fill('5000')
        m.get_by_role('button',name='Save emergency money').click()
        expect(m.locator('.reservehero .balance')).to_contain_text('5,000')
        expect(m.locator('.phone-nav')).to_be_visible()
        m.locator('.phone-nav [data-tab=home]').click()
        expect(m.locator('.mobile-menu')).to_be_hidden()
        expect(m.locator('.balance')).to_contain_text('30,000')
        expect(m.locator('.hero')).to_contain_text('Incomplete data')
        assert m.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Mobile viewport overflow'
        expect(m.locator('.backup-reminder')).to_be_visible()
        m.get_by_role('button',name='Back up records',exact=True).click()
        expect(m.locator('#backup-tools')).to_be_focused()
        with m.expect_download() as backup_event:
            m.get_by_role('button',name='Export JSON backup').click()
        expect(m.locator('#backup-date')).to_contain_text('Last backup download requested')
        m.locator('.phone-nav [data-tab=home]').click()
        expect(m.locator('.backup-reminder')).to_have_count(0)
        # Check all six screens across narrow phones, tablets, laptops and wide desktops.
        for width in (320, 360, 390, 768, 900, 1024, 1280, 1440, 1920):
            page.set_viewport_size({'width':width,'height':900})
            for section in ('home','records','decisions','reserves','assistant','settings'):
                if width <= 680:
                    expect(page.locator('.sidebar')).to_be_hidden()
                    expect(page.locator('.mobile-menu')).to_be_hidden()
                    expect(page.locator('.phone-nav')).to_be_visible()
                    if section in ('assistant','settings'):
                        page.locator('.phone-nav summary').click()
                    page.locator(f'.phone-nav [data-tab={section}]').click()
                    expect(page.locator(f'.phone-nav [data-tab={section}]')).to_have_attribute('aria-current','page')
                elif width <= 900:
                    expect(page.locator('.phone-nav')).to_be_hidden()
                    expect(page.locator('.sidebar')).to_be_hidden()
                    expect(page.locator('.mobile-nav')).to_be_hidden()
                    page.locator('.mobile-menu summary').click()
                    page.locator(f'.mobile-nav [data-tab={section}]').click()
                    expect(page.locator('.mobile-nav')).to_be_hidden()
                else:
                    expect(page.locator('.mobile-topbar')).to_be_hidden()
                    page.locator(f'.sidebar [data-tab={section}]').click()
                expect(page.locator(f'.sidebar [data-tab={section}]')).to_have_attribute('aria-current','page')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'Overflow: {width}px {section}'
            if 680 < width <= 900:
                page.locator('.mobile-menu summary').click()
                page.keyboard.press('Escape')
                expect(page.locator('.mobile-nav')).to_be_hidden()
            elif width > 900:
                expect(page.locator('.phone-nav')).to_be_hidden()
                expect(page.locator('header [data-tab=settings]')).to_have_count(0)
                expect(page.locator('.sidebar [data-tab=settings]')).to_be_visible()
        # Dedicated encrypted workspace lifecycle, with real IndexedDB and Web Crypto.
        page.set_viewport_size({'width':1440,'height':900})
        nav('settings')
        passphrase='test-only local workspace password'
        page.locator('#workspace-protect [name=password]').fill(passphrase)
        page.locator('#workspace-protect [name=repeat]').fill(passphrase)
        page.get_by_role('button',name='Encrypt local workspace').click()
        expect(page.get_by_role('button',name='Lock workspace')).to_be_visible()
        stored=page.evaluate("""async () => {const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('margin-local',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return await new Promise((resolve,reject)=>{const r=db.transaction('state').objectStore('state').get('business');r.onsuccess=()=>{db.close();resolve(r.result)};r.onerror=()=>reject(r.error)})}""")
        assert stored['format']=='margin-workspace-v1'
        assert 'openingCash' not in stored['payload'] and "Ada's Provision Store" not in stored['payload']
        page.get_by_role('button',name='Lock workspace').click()
        expect(page.get_by_role('heading',name='Unlock your workspace')).to_be_visible()
        expect(page.locator('.balance')).to_have_count(0)
        page.locator('#workspace-unlock [name=password]').fill('incorrect password 123')
        page.get_by_role('button',name='Unlock workspace').click()
        expect(page.get_by_role('alert')).to_contain_text('Incorrect')
        page.locator('#workspace-unlock [name=password]').fill(passphrase)
        page.get_by_role('button',name='Unlock workspace').click()
        expect(page.locator('.balance')).to_contain_text('261,234')
        nav('records')
        page.locator('#record [name=amount]').fill('777')
        page.once('dialog',lambda dialog: dialog.dismiss())
        nav('home')
        expect(page.locator('#record [name=amount]')).to_have_value('777')
        page.once('dialog',lambda dialog: dialog.accept())
        nav('home')
        expect(page.locator('.balance')).to_contain_text('261,234')
        nav('records')
        page.locator('#record [name=amount]').fill('100')
        page.locator('#record [name=cost]').fill('50')
        page.locator('#record [name=note]').fill('Encrypted test sale')
        page.locator('#record button[type=submit]').click()
        expect(page.get_by_text('Encrypted test sale',exact=True)).to_be_visible()
        page.clock.install()
        page.reload()
        expect(page.get_by_role('heading',name='Unlock your workspace')).to_be_visible()
        page.locator('#workspace-unlock [name=password]').fill(passphrase)
        page.get_by_role('button',name='Unlock workspace').click()
        expect(page.locator('.balance')).to_contain_text('261,334')
        # Storage guidance is confined to Settings; no sidebar storage label.
        expect(page.get_by_text('Stored on this device',exact=True)).to_have_count(0)
        nav('settings')
        expect(page.get_by_role('button',name='Reduce risk of browser data removal')).to_be_visible()
        page.evaluate("Object.defineProperty(navigator.storage,'persist',{configurable:true,value:async()=>true})")
        page.get_by_role('button',name='Reduce risk of browser data removal').click()
        expect(page.locator('#persistence-status')).to_contain_text('Backups are still necessary')
        # Fast-forward the actual browser clock rather than waiting five minutes.
        nav('records')
        page.locator('#record [name=amount]').fill('777')
        page.clock.fast_forward(301000)
        expect(page.get_by_role('heading',name='Unlock your workspace')).to_be_visible()
        expect(page.get_by_text('Locked after inactivity.',exact=False)).to_be_visible()
        expect(page.locator('.balance')).to_have_count(0)
        page.locator('#workspace-unlock [name=password]').fill(passphrase)
        page.get_by_role('button',name='Unlock workspace').click()
        expect(page.locator('.balance')).to_contain_text('261,334')
        # No discard prompt or immediate relock is allowed after an inactivity unlock.
        unexpected_dialogs=[]
        def reject_unexpected(dialog):
            unexpected_dialogs.append(dialog.message)
            dialog.dismiss()
        page.on('dialog',reject_unexpected)
        try:
            nav('records')
            expect(page.locator('#record')).to_be_visible()
            expect(page.locator('.sidebar [data-tab=records]')).to_have_attribute('aria-current','page')
            assert not unexpected_dialogs, unexpected_dialogs
        except Exception:
            print('Post-unlock diagnostic:',page.locator('main').inner_text()[:2000],unexpected_dialogs,errors,flush=True)
            raise
        finally:
            page.remove_listener('dialog',reject_unexpected)
        old_page=page
        page=context.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_default_timeout(8000)
        page.goto(URL)
        expect(page.get_by_role('heading',name='Unlock your workspace')).to_be_visible()
        with page.expect_download() as event:
            page.get_by_role('button',name='Download encrypted records').click()
        with tempfile.TemporaryDirectory() as tmp:
            locked_file=Path(tmp)/'locked.json'
            event.value.save_as(locked_file)
            import json
            assert json.loads(locked_file.read_text())['format']=='margin-encrypted-v1'
        expect(page.locator('#locked-backup-status')).to_contain_text('Encrypted download requested')
        expect(page.locator('.balance')).to_have_count(0)
        page.locator('#workspace-unlock [name=password]').fill(passphrase)
        page.get_by_role('button',name='Unlock workspace').click()
        expect(page.locator('.balance')).to_contain_text('261,334')
        old_page.close()
        # Daily workflow: edit interpreted transactions without losing the underlying validation.
        nav('assistant')
        expect(page.locator('#assistant-draft')).to_be_visible()
        page.locator('#assistant-draft [name=text]').fill('Cash sales 2000; expenses 1000')
        page.locator('#assistant-draft button[value=local]').click()
        expect(page.locator('#assistant-confirm [name=amount-0]')).to_have_value('2000')
        page.locator('#assistant-confirm [name=amount-0]').fill('3000')
        page.locator('#assistant-confirm [name=amount-1]').fill('500')
        page.locator('#assistant-confirm [name=note-0]').fill('Corrected daily sale')
        expect(page.locator('#draft-movement')).to_contain_text('2,500')
        page.locator('#assistant-confirm [name=confirmed]').check()
        page.locator('#assistant-confirm [name=amount-1]').fill('600')
        expect(page.locator('#assistant-confirm [name=confirmed]')).not_to_be_checked()
        page.locator('#assistant-confirm [name=amount-1]').fill('500')
        page.locator('#assistant-confirm [name=confirmed]').check()
        page.get_by_role('button',name='Save confirmed transactions').click()
        expect(page.get_by_text('Corrected daily sale',exact=True)).to_be_visible()
        expect(page.locator('#close-guidance')).to_contain_text('individual record(s) already exist')
        expect(page.get_by_role('button',name='Save daily close')).to_be_disabled()
        nav('home')
        expect(page.locator('.balance')).to_contain_text('263,834')
        page.get_by_role('button',name='Record expense').click()
        expect(page.locator('#record [name=cost]')).to_be_hidden()
        expect(page.locator('#record [name=dueDate]')).to_be_hidden()
        page.locator('#record [data-amount="5000"]').click()
        expect(page.locator('#record [name=amount]')).to_have_value('5000')
        page.locator('#record [name=kind]').select_option('creditStock')
        expect(page.locator('#record [name=dueDate]')).to_be_visible()
        expect(page.locator('#record [name=dueDate]')).to_have_attribute('required','')
        page.once('dialog',lambda dialog: dialog.accept())
        nav('assistant')
        page.locator('#assistant-draft [name=text]').fill('sales 1000')
        page.locator('#assistant-draft button[value=local]').click()
        expect(page.get_by_role('button',name='Save confirmed transactions')).to_be_disabled()
        assert not errors, errors
        browser.close()
        print('PASS: setup, sample, recording, persistence, cross-tab conflict, simulation, savings, plaintext and encrypted backup, offline reload and mobile overflow')
finally:
    if server is not None:
        server.terminate()
        server.wait(timeout=5)
