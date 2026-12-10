# Recovery verification

`live_catalog_export.sql` contains one read-only PostgreSQL catalog query. The captured response is `live_catalog_export.json`. The renderer and validator run locally:

```powershell
python database/verification/render_live_catalog.py
python database/verification/validate_recovery.py
```

The validator compares supplied table/column/default/nullability and constraint definitions with the captured live catalog and verifies the generated index, policy, function, trigger, and grant statements cover the catalog records. It does not execute recovery SQL or connect to the database.
