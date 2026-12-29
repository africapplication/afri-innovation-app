#!/usr/bin/env python3
"""Coupe la vibration d'appui long et l'étirement de fin de défilement (à lancer après `cap add android`)."""
import pathlib, re
f = next(pathlib.Path('android/app/src/main/java').rglob('MainActivity.java'), None)
if f is None:  # compilation iOS : aucun projet Android à corriger
    print('Pas de projet Android : correctif WebView ignoré.')
    raise SystemExit(0)
pkg = re.search(r'package\s+([\w.]+);', f.read_text()).group(1)
f.write_text(f"""package {pkg};

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    public void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        WebView web = getBridge().getWebView();
        web.setHapticFeedbackEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // Appui long : consommé partout, sauf dans les champs de saisie (copier-coller conservé)
        web.setOnLongClickListener(v -> web.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
    }}
}}
""")
print('MainActivity corrigée :', f)
