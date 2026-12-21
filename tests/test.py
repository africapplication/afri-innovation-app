# Test navigateur avec un Supabase simulé : python3 tests/test.py
import threading, functools, http.server, pathlib, subprocess, tempfile, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent.parent / 'client'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
# esbuild (devDependency du projet) est indispensable pour fabriquer le bundle de test : on le vérifie AVANT, avec un message clair.
def need_esbuild():
    try: r = subprocess.run(['node', '--input-type=module', '-e', "await import('esbuild')"], cwd=root.parent, capture_output=True, text=True)
    except FileNotFoundError: sys.exit("ERREUR : Node.js est introuvable. Installez Node.js (https://nodejs.org), puis relancez : npm install && python3 tests/test.py")
    if r.returncode != 0: sys.exit("ERREUR : esbuild n'est pas installé (dossier node_modules absent ou incomplet).\nÀ la racine du projet, lancez : npm install\npuis relancez : python3 tests/test.py")
need_esbuild()
# Le client charge UN seul fichier (assets/app.js, Supabase inclus) : on le remplace par une version de test avec un faux Supabase.
tests = pathlib.Path(__file__).parent; tmp = pathlib.Path(tempfile.mkdtemp()) / 'app.js'
subprocess.run(['node', str(tests.parent / 'tools/build-js.mjs'), '--stub', str(tests / 'supabase-stub.js'), '--out', str(tmp)], check=True)
APP = tmp.read_text()
routes = [p.stem for p in (root / 'js/pages').glob('*.js')]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 380, 'height': 800}, service_workers='block'); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('guide-v18-done','1')}catch(e){}")   # le guide de bienvenue ne doit pas masquer l'écran pendant le test
    pg.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
    pg.route('**/assets/app.js', lambda r: r.fulfill(body=APP, content_type='text/javascript'))
    base = f'http://127.0.0.1:{srv.server_port}/index.html'
    pg.goto(base); pg.wait_for_selector('#view h1, #view div')
    for n in routes:
        pg.goto(base + '#/' + n); pg.wait_for_timeout(250)
        ko = 'Chargement impossible' in pg.inner_text('#view'); print(n, 'ECHEC' if ko else 'OK')
        if ko: errs.append(n)
    # #/notification sans identifiant (ou invalide) : état vide « Notification introuvable », jamais « Invalid Date »
    for h in ('#/notification', '#/notification/pas-un-identifiant'):
        pg.goto(base + h); pg.wait_for_selector('#nd .empty', timeout=5000); t = pg.inner_text('#view')
        ok = 'Notification introuvable' in t and 'Invalid Date' not in t and 'Nouveau' not in t and pg.get_attribute('#nd .empty a', 'href') == '#/notifications'
        print(h, 'OK' if ok else 'ECHEC', repr(t[:90]))
        if not ok: errs.append(h)
    print('Pages OK' if not errs else errs); b.close()
srv.shutdown(); assert not errs
