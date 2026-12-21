#!/usr/bin/env python3
"""Add GoogleService-Info.plist to the Capacitor iOS App target resources."""
from pathlib import Path
import re
import sys

project = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("ios/App.xcodeproj/project.pbxproj")
if not project.is_file():
    raise SystemExit(f"Projet Xcode introuvable : {project}")
text = project.read_text(encoding="utf-8")
build_id = "F1A8B2C3D4E5F60718293A4B"
file_id = "F1A8B2C3D4E5F60718293A4C"
if build_id in text or file_id in text:
    raise SystemExit("Identifiants Firebase déjà présents dans le projet Xcode.")

build_section = "/* Begin PBXBuildFile section */"
file_section = "/* Begin PBXFileReference section */"
if build_section not in text or file_section not in text:
    raise SystemExit("Sections PBXBuildFile/PBXFileReference absentes.")

text = text.replace(build_section, build_section + f'''
        {build_id} /* GoogleService-Info.plist in Resources */ = {{isa = PBXBuildFile; fileRef = {file_id} /* GoogleService-Info.plist */; }};
''', 1)
text = text.replace(file_section, file_section + f'''
        {file_id} /* GoogleService-Info.plist */ = {{isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = "GoogleService-Info.plist"; sourceTree = "<group>"; }};
''', 1)

groups = list(re.finditer(r'/\* Begin PBXGroup section \*/(.*?)/\* End PBXGroup section \*/', text, re.S))
if not groups:
    raise SystemExit("Section PBXGroup absente.")
section = groups[0].group(1)
blocks = list(re.finditer(r'([A-F0-9]{24}) /\* [^*]+ \*/ = \{\s*isa = PBXGroup;(.*?)\n\s*\};', section, re.S))
target = None
for match in blocks:
    if re.search(r'\bpath = App;', match.group(2)):
        target = match
        break
if target is None:
    raise SystemExit("Groupe Xcode 'App' introuvable.")
body = target.group(2)
children = re.search(r'(children = \(\s*)(.*?)(\s*\);)', body, re.S)
if not children:
    raise SystemExit("Liste children du groupe App introuvable.")
body = body[:children.start()] + children.group(1) + children.group(2) + f'\n                {file_id} /* GoogleService-Info.plist */, ' + children.group(3) + body[children.end():]
section = section[:target.start(2)] + body + section[target.end(2):]
text = text[:groups[0].start(1)] + section + text[groups[0].end(1):]

resources = re.search(r'(/\* Begin PBXResourcesBuildPhase section \*/.*?files = \(\s*)(.*?)(\s*\);)', text, re.S)
if not resources:
    raise SystemExit("Phase PBXResourcesBuildPhase introuvable.")
text = text[:resources.start(2)] + resources.group(2) + f'\n                {build_id} /* GoogleService-Info.plist in Resources */, ' + text[resources.end(2):]
project.write_text(text, encoding="utf-8")
print("GoogleService-Info.plist ajouté aux ressources du projet Xcode.")
