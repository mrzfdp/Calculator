[app]
title = Calculator
package.name = simplecalculator
package.domain = org.mrzfdp
source.dir = .
source.include_exts = py,png,kv,atlas
source.exclude_dirs = tests,.git,.venv,.buildozer,bin
version = 1.0.0
requirements = python3,kivy==2.3.1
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
