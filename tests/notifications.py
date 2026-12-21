# Test navigateur : détail d'une notification, client (#/notification) et administration : python3 tests/notifications.py
# Client : vrai client Supabase (bundle construit avec esbuild) ; les réponses REST de /notifications sont simulées par scénario.
# Administration : Supabase simulé (tests/admin-listes-stub.js).
import threading, functools, http.server, pathlib, subprocess, tempfile, sys, json, datetime
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).parent; proj = here.parent
def need_esbuild():
    try: r = subprocess.run(['node', '--input-type=module', '-e', "await import('esbuild')"], cwd=proj, capture_output=True, text=True)
    except FileNotFoundError: sys.exit("ERREUR : Node.js est introuvable. Installez Node.js (https://nodejs.org), puis : npm install && python3 tests/notifications.py")
    if r.returncode != 0: sys.exit("ERREUR : esbuild n'est pas installé. À la racine du projet, lancez : npm install\npuis relancez : python3 tests/notifications.py")
need_esbuild()
def serve(directory):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(directory)))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return s
cli, adm = serve(proj / 'client'), serve(proj / 'admin')
tmp = pathlib.Path(tempfile.mkdtemp()) / 'app.js'
subprocess.run(['node', str(proj / 'tools/build-js.mjs'), '--out', str(tmp)], check=True, cwd=proj, capture_output=True)
APP = tmp.read_text(); ADMIN_STUB = (here / 'admin-listes-stub.js').read_text(); errs = []
def chk(c, m): print('OK   ' if c else 'ECHEC', m); (not c) and errs.append(m)
UUID = '123e4567-e89b-12d3-a456-426614174000'
NOW = datetime.datetime.now(datetime.timezone.utc).isoformat()
GOOD = {'id': UUID, 'title': 'Commande CMD-001 confirmée', 'body': 'Votre commande est confirmée.', 'kind': 'order', 'link': None, 'read_at': None, 'created_at': NOW}
CORS = {'access-control-allow-origin': '*'}
SCEN = [  # (nom, statut HTTP, corps JSON de /rest/v1/notifications, adresse)
    ('sans identifiant, réponse {}', 200, {}, '#/notification'),
    ('sans identifiant, réponse []', 200, [], '#/notification'),
    ('identifiant invalide, erreur 400', 400, {'code': '22P02', 'message': 'invalid input syntax for type uuid'}, '#/notification/pas-un-uuid'),
    ('identifiant adresse mal formée (%)', 200, {}, '#/notification/%E0%A4%A'),
    ('identifiant valide mais réponse {} (aucun champ)', 200, {}, '#/notification/' + UUID),
    ('identifiant valide, notification supprimée (406)', 406, {'code': 'PGRST116', 'message': 'no rows'}, '#/notification/' + UUID),
]
with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------------- CLIENT
    def client_page(status, body):
        pg = b.new_page(viewport={'width': 380, 'height': 800}, service_workers='block'); pg.on('pageerror', lambda e: errs.append('JS client: ' + str(e)))
        pg.add_init_script("try{localStorage.setItem('guide-v18-done','1')}catch(e){}")
        def h(r):
            u = r.request.url
            if '127.0.0.1' in u: return r.continue_()
            if 'supabase.co/rest/v1/notifications' in u and r.request.method == 'GET': return r.fulfill(status=status, body=json.dumps(body), content_type='application/json', headers=CORS)
            if 'supabase.co' in u: return r.fulfill(status=200, body='[]', content_type='application/json', headers=CORS)
            return r.abort()
        pg.route('**/*', h); pg.route('**/assets/app.js', lambda r: r.fulfill(body=APP, content_type='text/javascript')); return pg
    for name, status, body, hash_ in SCEN:
        pg = client_page(status, body); pg.goto(f'http://127.0.0.1:{cli.server_port}/index.html{hash_}'); pg.wait_for_selector('#nd .empty', timeout=6000)
        t = pg.inner_text('#view'); link = pg.locator('#nd .empty a.pill')
        chk('Notification introuvable' in t and 'Invalid Date' not in t and 'Nouveau' not in t and link.count() == 1 and link.get_attribute('href') == '#/notifications', f'client — {name} : état vide « Notification introuvable » + bouton retour')
        if name.startswith('sans identifiant, réponse {}'):
            link.click(); pg.wait_for_timeout(500); chk(pg.evaluate('location.hash') == '#/notifications', 'client — le bouton retour mène à #/notifications')
        pg.close()
    pg = client_page(200, GOOD); pg.goto(f'http://127.0.0.1:{cli.server_port}/index.html#/notification/{UUID}'); pg.wait_for_selector('#nd .nt-dtitle', timeout=6000); t = pg.inner_text('#view')
    chk('Commande CMD-001 confirmée' in t and 'Invalid Date' not in t and 'Nouveau' in t and not pg.locator('#nd .empty').count(), 'client — notification valide : détail affiché avec une vraie date (non-régression)'); pg.close()
    # ---------------- ADMINISTRATION
    def admin_page():
        pg = b.new_page(viewport={'width': 390, 'height': 844}, service_workers='block'); pg.on('pageerror', lambda e: errs.append('JS admin: ' + str(e)))
        pg.add_init_script("try{localStorage.setItem('admin-guide-v18-done','1')}catch(e){}")
        pg.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        pg.route('**/assets/vendor/supabase.js', lambda r: r.fulfill(body=ADMIN_STUB, content_type='text/javascript')); return pg
    base = f'http://127.0.0.1:{adm.server_port}/index.html'
    pg = admin_page(); pg.goto(base + '#/notification'); pg.wait_for_selector('#view *'); pg.wait_for_timeout(700)
    chk('Invalid Date' not in pg.inner_text('body') and pg.evaluate('location.hash') == '#/notification' and pg.locator('.nt-layer').count() == 0, 'admin — #/notification (route inexistante côté admin) : repli sur le tableau de bord, aucun « Invalid Date »')
    pg.goto(base + '#/notifications'); pg.wait_for_selector('.nt-card'); pg.wait_for_timeout(300)
    pg.click('.nt-card'); pg.wait_for_selector('.nt-layer .nt-dtitle'); t = pg.inner_text('.nt-layer')
    chk('Nouvelle commande CMD-001' in t and 'Invalid Date' not in t and pg.locator('.nt-layer .nt-when').count() == 1, 'admin — détail depuis la liste : titre et date valides'); pg.close()
    pg = admin_page(); pg.goto(base + '#/dashboard'); pg.wait_for_selector('.quick')
    pg.evaluate("window.__D.notifications = [{ id: 'n2', audience: 'staff', title: 'Sans date', body: 'Ligne incomplète', kind: 'system', link: null, read_at: null, created_at: null }]")
    pg.goto(base + '#/notifications'); pg.wait_for_selector('.nt-card'); pg.click('.nt-card'); pg.wait_for_selector('.nt-layer .nt-dtitle'); t = pg.inner_text('.nt-layer')
    print('     layer:', repr(t[:200]))
    chk('Sans date' in t and 'Invalid Date' not in t and pg.locator('.nt-layer .nt-when').count() == 0, 'admin — ligne sans date : le détail n’affiche plus « Invalid Date » (bloc date masqué)'); pg.close()
    b.close()
cli.shutdown(); adm.shutdown()
print('ERREURS:', errs); sys.exit(1 if errs else 0)
