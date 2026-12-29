"""
Builds docipdf-staging-deploy.zip: identical to docipdf-deploy.zip except that
`dist/` is the STAGING frontend build (Firebase project docipdf-71733, no
production GA tag). Run `npx vite build --mode staging --outDir dist-staging`
first.

Output: D:\\QA\\hay-pdf (3)\\docipdf-staging-deploy.zip
"""
import os
import zipfile

root = r"D:\QA\hay-pdf (3)"
out = os.path.join(root, "docipdf-staging-deploy.zip")
staging_dist = os.path.join(root, "dist-staging")

include_files = [
    "package.json", "package-lock.json", "server.js", "server.ts", "README.md",
    "index.html", "vite.config.ts", "tsconfig.json",
    "firebase-applet-config.json", "metadata.json", ".env.example",
    "firestore.rules", "firestore.indexes.json", "firebase.json", "firebase-blueprint.json",
    "eslint.config.js", "favicon.ico", "vendor/xlsx-0.20.3.tgz",
]
include_dirs = ["src", "public"]

if not os.path.isdir(staging_dist):
    raise SystemExit("missing dist-staging — run: npx vite build --mode staging --outDir dist-staging")

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in include_files:
        p = os.path.join(root, f)
        if os.path.isfile(p):
            z.write(p, f)
        else:
            print("missing", f)
    for d in include_dirs:
        base = os.path.join(root, d)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in ("node_modules", ".git")]
            for fn in filenames:
                p = os.path.join(dirpath, fn)
                rel = os.path.relpath(p, root).replace("\\", "/")
                z.write(p, rel)
    for dirpath, dirnames, filenames in os.walk(staging_dist):
        dirnames[:] = [x for x in dirnames if x not in ("node_modules", ".git")]
        for fn in filenames:
            p = os.path.join(dirpath, fn)
            rel = "dist/" + os.path.relpath(p, staging_dist).replace("\\", "/")
            z.write(p, rel)

print("created", out, os.path.getsize(out))
