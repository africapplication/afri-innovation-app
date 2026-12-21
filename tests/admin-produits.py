# Test navigateur de la page Produits de l'administration (Supabase simulé) : python3 tests/admin-produits.py
# « Nouveau produit » s'ouvre dans une feuille (dialog.sheet, <form id="dlgform">) ; « Modifier » ouvre la page dédiée (<form id="pe-form">).
import threading, functools, http.server, pathlib, json, base64, sys
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).parent; root = here.parent / 'admin'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
STUB = (here / 'admin-supabase-stub.js').read_text()
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
photo = here.parent / 'client/assets/img/home/textile.webp'
out = pathlib.Path('/home/claude/shots'); out.mkdir(exist_ok=True)
errs = []
def check(cond, msg):
    print(('OK   ' if cond else 'ECHEC'), msg)
    if not cond: errs.append(msg)
def serve(route):
    u = route.request.url
    if '/__media/' in u: return route.fulfill(body=PNG, content_type='image/png')
    if 'supabase.co/rest/v1/products' in u:   # lecture « comme la boutique » (visiteur anonyme) : seuls les produits publiés
        return route.fulfill(body=json.dumps(pg.evaluate('window.__db.products.filter(p=>p.active)')), content_type='application/json')
    if 'supabase.co' in u: return route.fulfill(body='[]', content_type='application/json')
    if '127.0.0.1' in u: return route.continue_()
    return route.abort()
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('JS: ' + str(e)))
    pg.add_init_script("try{localStorage.setItem('admin-guide-v18-done','1')}catch(e){}")
    pg.route('**/*', serve)
    pg.route('**/assets/vendor/supabase.js', lambda r: r.fulfill(body=STUB, content_type='text/javascript'))
    base = f'http://127.0.0.1:{srv.server_port}/index.html'
    db = lambda expr: pg.evaluate('window.__db.' + expr)
    def new_product(name, price, promo='', photo_file=None):
        pg.click('#pp-new'); pg.wait_for_selector('dialog.sheet[open] #dlgform')
        if photo_file: pg.set_input_files('dialog.sheet[open] [data-pick=add] input[type=file]', str(photo_file)); pg.wait_for_selector('dialog.sheet[open] .product-preview-item', timeout=8000)
        pg.fill('#dlgform [name=name]', name); pg.fill('#dlgform [name=price]', str(price))
        if promo: pg.fill('#dlgform [name=promo]', str(promo))
    def save_dialog():
        pg.click('dialog.sheet[open] #dlgform button[type=submit]'); pg.wait_for_selector('dialog.sheet[open]', state='detached', timeout=8000)
    def ok_alert():
        pg.wait_for_selector('dialog.dlg[open]', timeout=8000); txt = pg.inner_text('dialog.dlg[open]'); pg.click('dialog.dlg[open] button'); pg.wait_for_selector('dialog.dlg[open]', state='detached'); return txt

    pg.goto(base + '#/products'); pg.wait_for_selector('#pp-grid'); pg.wait_for_timeout(300)
    check('Aucun produit' in pg.inner_text('#pp-grid'), 'liste vide au départ')

    # --- Ouverture du formulaire : feuille « dlgform », pas la page #pe-form
    pg.click('#pp-new'); pg.wait_for_selector('dialog.sheet[open] #dlgform')
    check(pg.locator('dialog.sheet[open] form#dlgform').count() == 1 and pg.locator('#pe-form').count() == 0, 'Nouveau produit : le formulaire s’ouvre dans dialog.sheet > form#dlgform')
    check(all(pg.locator(f'#dlgform [name={n}]').count() == 1 for n in ('name', 'price', 'compare', 'promo', 'unit', 'initial_stock', 'track_stock', 'active')), 'champs : nom, prix, ancien prix, promo, unité, stock de départ, suivi, publication')
    check(pg.locator('#dlgform [data-pick=add]').count() == 1 and pg.locator('#dlgform [data-pick=multi]').count() == 1 and pg.locator('#dlgform [data-pick=cam]').count() == 1, 'trois façons d’ajouter une photo (une, plusieurs, appareil photo)')
    pg.screenshot(path=str(out / 'formulaire.png')); pg.click('dialog.sheet[open] #x'); pg.wait_for_selector('dialog.sheet[open]', state='detached')
    pg.wait_for_timeout(250)
    check(pg.locator('dialog.sheet').count() == 0 and db('products.length') == 0, 'Annuler ferme la feuille sans rien créer')

    # --- Enregistrement avec photo
    new_product('Maillot Niger', 7500, 6000, photo)
    check('1' in pg.inner_text('dialog.sheet[open] #productPreview') or pg.locator('dialog.sheet[open] .product-preview-item').count() == 1, 'photo choisie : aperçu affiché dans la feuille')
    pg.screenshot(path=str(out / 'formulaire-rempli.png'))
    save_dialog(); pg.wait_for_selector('#pp-grid .pp-card', timeout=8000); pg.wait_for_timeout(600)
    prod = db('products[0]')
    check(len(db('products')) == 1 and prod['name'] == 'Maillot Niger' and prod['sale_price'] == 7500 and prod['promo_price'] == 6000 and prod['active'] is True, f'produit enregistré : {prod["name"]} {prod["sale_price"]} FCFA, promo {prod["promo_price"]}, publié')
    check(len(db('stock_movements')) == 1 and prod['stock_qty'] == 1, 'stock de départ enregistré (1)')
    up = pg.evaluate('window.__uploads')
    check(len(up) == 1 and up[0]['path'].startswith('products/' + prod['id'] + '/') and up[0]['type'] in ('image/webp', 'image/jpeg'), f'photo compressée et envoyée : {up and up[0]["type"]} {up and up[0]["size"]} o')
    check(prod['images'] == [up[0]['path']] and prod['image_path'] == up[0]['path'], 'photo rattachée au produit (images + image_path)')
    check(pg.locator('dialog.dlg[open]').count() == 0, 'aucun avertissement : produit créé avec photo et stock')
    card = pg.inner_text('#pp-grid'); check('Maillot Niger' in card and ('En ligne' in card or 'Publié' in card), f'carte affichée dans la liste : {card[:60]!r}')
    pg.screenshot(path=str(out / 'liste.png'), full_page=True)

    # --- Dépublier puis republier
    pg.click('[data-toggle]'); pg.wait_for_selector('.pp-badge.draft'); check(db('products[0].active') is False, 'dépublier → Brouillon')
    pg.click('[data-toggle]'); pg.wait_for_selector('.pp-badge.live'); pg.wait_for_timeout(800)
    check(db('products[0].active') is True and 'visible dans la boutique' in pg.inner_text('#pp-flash'), 'republier → confirmation boutique')

    # --- Échec d'envoi de photo : produit conservé, message clair
    pg.evaluate('window.__failUpload = true')
    new_product('Casquette', 3000, '', photo); save_dialog()
    msg = ok_alert()
    check('photos n’ont pas pu être envoyées' in msg and 'Réessayer' not in msg and 'Photos' in msg, 'échec d’envoi expliqué, avec la marche à suivre')
    pg.wait_for_selector('#pp-grid .pp-card >> nth=1', timeout=8000)
    check(len(db('products')) == 2 and db('products.find(p=>p.name=="Casquette")') is not None and not db('products.find(p=>p.name=="Casquette").images'), 'le produit est conservé malgré l’échec (sans photo)')
    pg.evaluate('window.__failUpload = false')

    # --- Sans photo : avertissement
    new_product('Stylo', 500); save_dialog(); msg = ok_alert()
    check('SANS photo' in msg, 'création sans photo : avertissement « SANS photo »')
    pg.wait_for_selector('#pp-grid .pp-card >> nth=2', timeout=8000)

    # --- Variantes
    pid = prod['id']; pg.click(f'[data-variants="{pid}"]'); pg.wait_for_selector('dialog.pub-dialog[open] #variant-add')
    check('Aucune variante' in pg.inner_text('dialog.pub-dialog'), 'variantes : liste vide au départ')
    pg.fill('#variant-add [name=label]', 'Rouge · XL'); pg.fill('#variant-add [name=price]', '8000'); pg.fill('#variant-add [name=stock]', '4')
    pg.click('#variant-add button[type=submit]'); pg.wait_for_selector('dialog.pub-dialog .variant-list article'); pg.wait_for_timeout(300)
    tx = pg.inner_text('dialog.pub-dialog')
    check('Rouge · XL' in tx and 'Stock : 4' in tx and len(db('product_variants')) == 1 and db('product_variants[0].product_id') == pid, 'variante ajoutée avec son stock (4)')
    check(len(db('product_variant_movements')) == 1, 'mouvement de stock initial de la variante enregistré')
    pg.click('[data-vtoggle]'); pg.wait_for_selector('dialog.pub-dialog [data-vtoggle]:has-text("Activer")'); check(db('product_variants[0].active') is False, 'variante désactivée')
    pg.screenshot(path=str(out / 'variantes.png')); pg.click('#vclose'); pg.wait_for_selector('dialog.pub-dialog[open]', state='detached')

    # --- Modification : page dédiée (#pe-form)
    pg.click(f'a[href="#/products/{pid}"]'); pg.wait_for_selector('#pe-form'); pg.wait_for_timeout(300)
    check(pg.input_value('#pe-form [name=name]') == 'Maillot Niger' and pg.input_value('#pe-form [name=sale_price]') == '7500', 'Modifier : la page #pe-form reprend les valeurs du produit')
    pg.fill('#pe-form [name=sale_price]', '8000'); pg.click('#pe-save'); pg.wait_for_selector('#pp-grid .pp-card', timeout=8000); pg.wait_for_timeout(600)
    check(db('products.find(p=>p.id=="%s").sale_price' % pid) == 8000, 'Modifier : nouveau prix enregistré (8000)')

    # --- Diagnostic
    pg.click('#pp-diag'); pg.wait_for_selector('.pd-list li >> nth=8', timeout=10000); pg.wait_for_timeout(500)
    diag = pg.inner_text('.pe-diag'); check('Envoi de photo réussi' in diag and 'Lecture boutique' in diag, 'diagnostic complet')
    b.close()
srv.shutdown()
print('\nTous les contrôles sont passés.' if not errs else '\nÉCHECS : ' + '; '.join(errs)); sys.exit(1 if errs else 0)
