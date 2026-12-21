#!/usr/bin/env python3
"""Regroupe les feuilles de style du client en UN fichier léger (client/assets/css/bundle.css).

Ce que fait l'outil :
  1. assemble les feuilles dans l'ordre (la dernière l'emporte, comme avant) ;
  2. supprime les règles qui visent des classes / identifiants que l'application n'utilise plus (aucun
     fichier .js ni .html du client ne les cite) ;
  3. retire d'une règle les propriétés déjà redéfinies plus loin par la même règle (même sélecteur, même contexte) ;
  4. supprime les @keyframes jamais appelées, puis compacte.

À relancer après toute modification des CSS :  python3 tools/bundle-css.py
Option --report : liste ce qui a été supprimé.  Option --raw : assemble sans rien supprimer (pour comparer)."""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'client'
CSS = ROOT / 'assets/css'
ORDER = ['fonts', 'tokens', 'app', 'design', 'anim', 'ux', 'guide', 'pro', 'nova', 'v21', 'v22', 'v23', 'notif', 'v1', 'compact']
REPORT = '--report' in sys.argv

# ---------- 1. Mots utilisés par l'application (classes, identifiants, attributs data-*)
corpus = ''
for f in list((ROOT / 'js').rglob('*.js')) + [ROOT / 'index.html']:
    corpus += f.read_text() + '\n'
WORDS = set(re.findall(r'[A-Za-z_][\w-]*', corpus))

# ---------- analyse tolérante du CSS
def split_top(s, sep):
    out, depth, q, cur = [], 0, None, ''
    for ch in s:
        if q:
            cur += ch
            if ch == q: q = None
            continue
        if ch in '"\'': q = ch; cur += ch; continue
        if ch in '([': depth += 1
        elif ch in ')]': depth -= 1
        if ch == sep and depth == 0: out.append(cur); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur)
    return out

def parse(css):
    """-> liste de noeuds : ('rule', sélecteur, [(prop, valeur, important)]) | ('at', prélude, enfants) | ('raw', texte)"""
    nodes, i, n = [], 0, len(css)
    while i < n:
        j = i; depth = 0; q = None
        while j < n:
            ch = css[j]
            if q:
                if ch == q: q = None
            elif ch in '"\'': q = ch
            elif ch == '(': depth += 1
            elif ch == ')': depth -= 1
            elif depth == 0 and ch in '{;': break
            j += 1
        head = css[i:j].strip()
        if j >= n: break
        if css[j] == ';':            # @import / @charset
            if head: nodes.append(('raw', head + ';'))
            i = j + 1; continue
        d, k, q = 1, j + 1, None     # bloc { … } équilibré
        while k < n and d:
            ch = css[k]
            if q:
                if ch == q: q = None
            elif ch in '"\'': q = ch
            elif ch == '{': d += 1
            elif ch == '}': d -= 1
            k += 1
        body = css[j + 1:k - 1]
        if head.startswith('@'):
            name = head.split()[0].split('(')[0]
            if name in ('@media', '@supports', '@layer', '@container'):
                nodes.append(('at', head, parse(body)))
            else:
                nodes.append(('raw', head + '{' + body + '}'))   # @font-face, @keyframes…
        else:
            decls = []
            for d_ in split_top(body, ';'):
                if ':' not in d_: continue
                p, v = d_.split(':', 1)
                v = v.strip(); imp = bool(re.search(r'!\s*important\s*$', v))
                decls.append((p.strip(), v, imp))
            nodes.append(('rule', head, decls))
        i = k
    return nodes

# ---------- 2. sélecteurs morts
def alive(sel):
    for m in re.finditer(r'(?<![\w-])[.#]([A-Za-z_][\w-]*)', re.sub(r'\[[^\]]*\]|"[^"]*"|\'[^\']*\'|\([^)]*\)', lambda m: m.group(0) if m.group(0).startswith(':') else '', sel)):
        if m.group(1) not in WORDS: return False
    return True

removed = []
def purge(nodes, ctx=''):
    out = []
    for nd in nodes:
        if nd[0] == 'rule':
            keep = [s for s in split_top(nd[1], ',') if alive(s)]
            if len(keep) != len(split_top(nd[1], ',')):
                removed.append(nd[1] if not keep else '(partiel) ' + nd[1])
            if keep and nd[2]: out.append(('rule', ','.join(s.strip() for s in keep), nd[2]))
        elif nd[0] == 'at':
            ch = purge(nd[2], ctx + nd[1])
            if ch: out.append(('at', nd[1], ch))
        else: out.append(nd)
    return out

MODERN = re.compile(r'color-mix|[sdl]v[hw]|clamp\(|min\(|max\(|balance|\bclip\b|subgrid|oklch|lab\(|:has\(')
# ---------- 3. propriétés écrasées plus loin (même sélecteur, même contexte)
def dedupe(nodes):
    seen = {}                                   # (contexte, sélecteur) -> {prop: (noeud, index)}
    def walk(ns, ctx):
        for idx in range(len(ns) - 1, -1, -1):  # de la fin vers le début : la règle la plus tardive gagne
            nd = ns[idx]
            if nd[0] == 'at': walk(nd[2], ctx + '|' + nd[1])
            elif nd[0] == 'rule':
                key = (ctx, ' '.join(nd[1].split()))
                later = seen.setdefault(key, {})
                kept = []
                for p, v, imp in nd[2]:
                    if p in later and (later[p][0] or not imp) and not MODERN.search(later[p][1]):
                        continue            # redéfinie plus loin, sans risque pour les vieux téléphones
                    kept.append((p, v, imp))
                for p, v, imp in nd[2]:
                    if p not in later: later[p] = (imp, v)
                ns[idx] = ('rule', nd[1], kept)
    walk(nodes, '')
    def clean(ns):
        out = []
        for nd in ns:
            if nd[0] == 'rule':
                if nd[2]: out.append(nd)
            elif nd[0] == 'at':
                ch = clean(nd[2])
                if ch: out.append(('at', nd[1], ch))
            else: out.append(nd)
        return out
    return clean(nodes)

# ---------- 4. sortie compacte
def emit(nodes):
    s = ''
    for nd in nodes:
        if nd[0] == 'rule':
            sel = re.sub(r'\s*,\s*', ',', ' '.join(nd[1].split()))
            body = ';'.join(f'{p}:{re.sub(chr(10), " ", " ".join(v.split()))}' for p, v, _ in nd[2])
            s += f'{sel}{{{body}}}'
        elif nd[0] == 'at': s += f'{" ".join(nd[1].split())}{{{emit(nd[2])}}}'
        else: s += re.sub(r'\s+', ' ', re.sub(r'\s*([{};:,])\s*', r'\1', nd[1]))
    return s

text = ''
for name in ORDER:
    f = CSS / f'{name}.css'
    if f.exists(): text += re.sub(r'/\*.*?\*/', '', f.read_text(), flags=re.S) + '\n'
tree = parse(text) if '--raw' in sys.argv else dedupe(purge(parse(text)))
out = emit(tree)

# @keyframes jamais appelées
def drop_unused_keyframes(css):
    for m in list(re.finditer(r'@keyframes ([\w-]+)\{(?:[^{}]|\{[^{}]*\})*\}', css)):
        name = m.group(1)
        if len(re.findall(r'(?<![\w-])' + re.escape(name) + r'(?![\w-])', css)) < 2 and name not in WORDS:
            css = css.replace(m.group(0), ''); removed.append('@keyframes ' + name)
    return css
out = drop_unused_keyframes(out)
(CSS / 'bundle.css').write_text(out + '\n')
print('bundle.css', len(out.encode()), 'octets,', len(removed), 'règles retirées')
if REPORT: print('\n'.join(removed))
