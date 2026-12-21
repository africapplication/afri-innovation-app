# Test navigateur du menu de l'administration (Supabase simulé) : python3 tests/admin-menu.py
# Plus de menu latéral (tiroir) : la feuille « Plus » (#sheet) est le seul menu. Le bouton retour passe en tête de l'en-tête sur les sous-pages.
import threading, functools, http.server, pathlib, sys
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).parent; root = here.parent / 'admin'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
STUB = (here / 'admin-listes-stub.js').read_text(); errs = []
out = pathlib.Path('/home/claude/shots'); out.mkdir(exist_ok=True)
def chk(c, m): print('OK   ' if c else 'ECHEC', m); (not c) and errs.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('JS: ' + str(e)))
    pg.add_init_script("try{localStorage.setItem('admin-guide-v18-done','1')}catch(e){}")
    pg.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
    pg.route('**/assets/vendor/supabase.js', lambda r: r.fulfill(body=STUB, content_type='text/javascript'))
    base = f'http://127.0.0.1:{srv.server_port}/index.html'
    pg.goto(base + '#/dashboard'); pg.wait_for_selector('.quick'); pg.wait_for_timeout(600)
    chk(pg.locator('#menuBtn').count() == 0 and pg.locator('#drawer').count() == 0, 'plus de bouton menu ni de tiroir latéral')
    chk(pg.evaluate("[...document.querySelectorAll('#top > div > *')].find(e=>!e.hidden).className") == 'lg', 'accueil : le logo est le premier élément visible de l’en-tête')
    pg.click('#more'); pg.wait_for_timeout(450)
    chk(pg.evaluate("document.getElementById('sheet').classList.contains('open')") and pg.locator('#sheet .pl-t').count() >= 10, 'la feuille « Plus » s’ouvre (tuiles de modules)')
    chk('Équipe' in pg.locator('#sheet').text_content(), 'Équipe présente dans « Plus »')
    pg.click('#sheet .pl-t[data-r=clients]'); pg.wait_for_selector('.mg-item,.mg-tap,.empty', timeout=5000); pg.wait_for_timeout(450)
    chk(pg.evaluate('location.hash') == '#/clients', 'une tuile de « Plus » ouvre la page')
    ids = pg.evaluate("[...document.querySelectorAll('#top > div > *')].slice(0,2).map(e=>e.className)")
    chk('back' in ids[0], f'sous-page : bouton retour en premier {ids}')
    pg.click('#more'); pg.wait_for_timeout(450); pg.mouse.click(195, 60); pg.wait_for_timeout(450)
    chk(not pg.evaluate("document.getElementById('sheet').classList.contains('open')"), '« Plus » : appui dans le vide la referme')
    pg.click('#more'); pg.wait_for_timeout(450); pg.keyboard.press('Escape'); pg.wait_for_timeout(450)
    chk(not pg.evaluate("document.getElementById('sheet').classList.contains('open')"), '« Plus » : Échap la referme')
    b.close()
print('ERREURS:', errs); sys.exit(1 if errs else 0)
