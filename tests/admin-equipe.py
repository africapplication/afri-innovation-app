# Test navigateur du module « Équipe et employés » (Supabase simulé) : python3 tests/admin-equipe.py
import threading, functools, http.server, pathlib, sys
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).parent; root = here.parent / 'admin'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
STUB = (here / 'admin-listes-stub.js').read_text(); errs = []
# Données d'équipe + enregistrement des appels RPC
STUB = STUB.replace("const D = {", "const D = {\n  staff_members: [\n    { id: 'u1', user_id: 'u1', role: 'super_admin', active: true, created_at: now, full_name: 'Patron', email: 'a@t.l', phone: null },\n    { id: 'u2', user_id: 'u2', role: 'employee', active: true, created_at: now, full_name: 'Aminata Issa', email: 'aminata@x.ne', phone: '90111111' },\n    { id: 'u3', user_id: 'u3', role: 'employee', active: false, created_at: now, full_name: '', email: 'sans-nom@x.ne', phone: null }],", 1)
STUB = STUB.replace("const rpc = async n =>", "window.__rpc = [];\nconst rpc = async (n, a) => { window.__rpc.push([n, a]); return rpc0(n); };\nconst rpc0 = async n =>", 1)
def chk(c, m): print('OK   ' if c else 'ECHEC', m); (not c) and errs.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('JS: ' + str(e)))
    pg.add_init_script("try{localStorage.setItem('admin-guide-v18-done','1')}catch(e){}")
    pg.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
    pg.route('**/assets/vendor/supabase.js', lambda r: r.fulfill(body=STUB, content_type='text/javascript'))
    base = f'http://127.0.0.1:{srv.server_port}/index.html'
    calls = lambda: pg.evaluate('window.__rpc.filter(c=>c[0]!=="current_user_role"&&c[0]!=="my_permissions"&&c[0]!=="admin_dashboard"&&c[0]!=="admin_search")')
    pg.goto(base + '#/admins'); pg.wait_for_selector('.mg-item'); pg.wait_for_timeout(400)
    chk(pg.locator('.mg-item').count() == 3, '3 membres listés')
    tx = pg.inner_text('#d')
    chk('Aminata Issa' in tx and 'aminata@x.ne' in tx and 'Employé' in tx, 'nom, e-mail et rôle affichés')
    chk('sans-nom@x.ne' in pg.locator('.mg-item').nth(2).inner_text() and 'Inactif' in pg.locator('.mg-item').nth(2).inner_text(), 'compte sans nom : e-mail en titre, statut Inactif')
    chk('Équipe' in pg.inner_text('#view h1'), 'titre du module : ' + pg.inner_text('h1'))
    chk(pg.locator('.order-quick button').count() == 4, 'filtres par rôle : ' + str(pg.locator('.order-quick button').all_inner_texts()))
    chk(pg.locator('[data-module-create]').count() == 1 and 'Ajouter un employé' in pg.inner_text('[data-module-create]'), 'bouton « Ajouter un employé »')
    # Ajout
    pg.click('[data-module-create]'); pg.wait_for_selector('dialog[open] form#dlgform'); pg.wait_for_timeout(300)
    chk(pg.locator('dialog[open] [name=email]').count() == 1 and pg.locator('dialog[open] [name=role] option').count() == 2, 'formulaire : e-mail + rôle (employé / administrateur)')
    pg.fill('dialog[open] [name=email]', '  Nouveau@Boutique.NE '); pg.click('dialog[open] button[type=submit]'); pg.wait_for_timeout(500)
    c = calls(); chk(c and c[-1][0] == 'promote_to_staff' and c[-1][1] == {'p_email': 'nouveau@boutique.ne', 'p_role': 'employee'}, f'appel promote_to_staff : {c[-1:] }')
    chk(pg.locator('dialog[open]').count() == 0, 'fenêtre fermée après ajout')
    # Changement de rôle
    pg.locator('.mg-item').nth(1).locator('[data-a="0"]').click(); pg.wait_for_selector('dialog[open] form#dlgform'); pg.wait_for_timeout(300)
    chk(pg.input_value('dialog[open] [name=role]') == 'employee', 'rôle actuel présélectionné')
    pg.select_option('dialog[open] [name=role]', 'admin'); pg.click('dialog[open] button[type=submit]'); pg.wait_for_timeout(500)
    c = calls(); chk(c[-1][0] == 'set_staff_role' and c[-1][1] == {'p_user': 'u2', 'p_role': 'admin'}, f'appel set_staff_role : {c[-1]}')
    # Désactivation avec confirmation
    pg.locator('.mg-item').nth(1).locator('[data-a="1"]').click(); pg.wait_for_selector('dialog.dlg[open]'); pg.click('dialog.dlg[open] .pill:not(.dlg-no)'); pg.wait_for_timeout(500)
    c = calls(); chk(c[-1][0] == 'set_staff_active' and c[-1][1] == {'p_user': 'u2', 'p_active': False}, f'appel set_staff_active : {c[-1]}')
    # Réactivation d'un compte inactif : pas de confirmation
    pg.locator('.mg-item').nth(2).locator('[data-a="1"]').click(); pg.wait_for_timeout(500)
    c = calls(); chk(c[-1][0] == 'set_staff_active' and c[-1][1] == {'p_user': 'u3', 'p_active': True}, f'réactivation directe : {c[-1]}')
    # Retrait
    pg.locator('.mg-item').nth(1).locator('[data-a="2"]').click(); pg.wait_for_selector('dialog.dlg[open]'); pg.click('dialog.dlg[open] .dlg-no'); pg.wait_for_timeout(300)
    chk(calls()[-1][0] == 'set_staff_active', 'retrait annulé : aucun appel')
    pg.locator('.mg-item').nth(1).locator('[data-a="2"]').click(); pg.wait_for_selector('dialog.dlg[open]'); pg.click('dialog.dlg[open] .pill:not(.dlg-no)'); pg.wait_for_timeout(500)
    c = calls(); chk(c[-1][0] == 'remove_staff' and c[-1][1] == {'p_user': 'u2'}, f'appel remove_staff : {c[-1]}')
    # Soi-même : refus côté interface
    n = len(calls()); pg.locator('.mg-item').nth(0).locator('[data-a="2"]').click(); pg.wait_for_timeout(500)
    chk(len(calls()) == n and 'votre propre compte' in pg.inner_text('#toast'), 'on ne peut pas se retirer soi-même : ' + pg.inner_text('#toast'))
    pg.screenshot(path='/tmp/admin-equipe.png')
    # Menu
    pg.goto(base + '#/dashboard'); pg.wait_for_selector('.quick'); pg.wait_for_timeout(500)
    chk('Équipe' in pg.locator('#sheet').text_content(), 'entrée « Équipe » dans le menu « Plus »')
    b.close()
print('ERREURS:', errs); sys.exit(1 if errs else 0)
