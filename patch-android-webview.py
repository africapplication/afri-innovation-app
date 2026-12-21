#!/usr/bin/env python3
"""Coupe la vibration d'appui long et l'étirement de fin de défilement (à lancer après `cap add android`)."""
import pathlib, re
f = next(pathlib.Path('android/app/src/main/java').rglob('MainActivity.java'))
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
    }}
}}
""")
print('MainActivity corrigée :', f)
