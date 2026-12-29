# Archive — hay-pdf (3).zip snapshot (2026-12-04)

The original `hay-pdf (3).zip` archive (~247 MB) exceeds GitHub's 100 MB per-file limit,
so it is stored here as four byte-for-byte split parts:

- `hay-pdf-snapshot-2026-12-04.zip.part-aa` (80 MB)
- `hay-pdf-snapshot-2026-12-04.zip.part-ab` (80 MB)
- `hay-pdf-snapshot-2026-12-04.zip.part-ac` (80 MB)
- `hay-pdf-snapshot-2026-12-04.zip.part-ad` (~6.8 MB)

MD5 of the original zip: `d38bc78cada4ce3fd3dd1791e36e338b`

## Reassemble

Linux / macOS / Git Bash:

```bash
cat hay-pdf-snapshot-2026-12-04.zip.part-* > hay-pdf-snapshot-2026-12-04.zip
md5sum hay-pdf-snapshot-2026-12-04.zip
```

Windows (cmd):

```bat
copy /b hay-pdf-snapshot-2026-12-04.zip.part-aa+hay-pdf-snapshot-2026-12-04.zip.part-ab+hay-pdf-snapshot-2026-12-04.zip.part-ac+hay-pdf-snapshot-2026-12-04.zip.part-ad hay-pdf-snapshot-2026-12-04.zip
```

The archive is an older full snapshot of the project (source, QA artifacts, `dist/`, and `node_modules/`).
