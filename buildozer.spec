[app]
title = Calculator
package.name = simplecalculator
package.domain = org.mrzfdp
source.dir = .
source.include_exts = py,png,kv,atlas
source.exclude_dirs = tests,.git,.venv,.buildozer,bin
version = 1.0.0
# Kivy 2.3.1 supports Python 3.13; avoid p4a's newer Python 3.14 default.
# charset-normalizer 3.5.x supplies Android wheels rejected by p4a's host pip.
requirements = hostpython3==3.13.7,python3==3.13.7,kivy==2.3.1,charset-normalizer==3.4.0
orientation = portrait
fullscreen = 0
icon.filename = %(source.dir)s/assets/icon.png

# No runtime permissions or network access are required.
android.api = 35
android.minapi = 24
android.archs = arm64-v8a
android.accept_sdk_license = True

[buildozer]
log_level = 2
warn_on_root = 1
