import os, zipfile

root = r"D:\QA\hay-pdf (3)"
out = os.path.join(root, "docipdf-deploy.zip")
include_files = [
    "package.json", "package-lock.json", "server.js", "server.ts",
    "index.html", "vite.config.ts", "tsconfig.json",
    "firebase-applet-config.json", "metadata.json", ".env.example",
    "firestore.rules", "favicon.ico", "icon-512.png", "og-image.png",
]
include_dirs = ["src", "public", "dist"]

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
print("created", out, os.path.getsize(out))
