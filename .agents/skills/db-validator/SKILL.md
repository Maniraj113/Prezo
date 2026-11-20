---
name: db-validator
description: Validates SQL schemas. Use when editing .sql files.
---

# Instructions
1. Use snake_case table names
2. Require primary key `id`
3. Block DROP TABLE statements

## Extended Guidelines
- Every table created must adhere to PostgreSQL conventions using `snake_case` naming for both table names and column names.
- All primary keys must be named `id` (e.g. `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` or `id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY`).
- Destructive statements like `DROP TABLE` or `TRUNCATE` are strictly blocked in production migrations unless explicitly consented to.
- Foreign keys should be properly indexed to ensure query performance.
- When validating schemas, run `node scripts/validate.js <path-to-sql-file>` to automatically check compliance.
