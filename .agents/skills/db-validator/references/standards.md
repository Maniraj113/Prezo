# SQL Schema Standards for Prezo

## Rules
1. **Naming Conventions**:
   - All table names must use `snake_case`.
   - Plural names for collections (e.g., `employees`, `doctors`, `visits`).
   - Column names must use `snake_case`.

2. **Primary Keys**:
   - Every table must have a primary key named `id`.
   - Prefer UUIDs (`uuid PRIMARY KEY DEFAULT gen_random_uuid()`) for distributed safety and security.

3. **Destructive Operations**:
   - Never commit `DROP TABLE`, `DROP DATABASE`, or `TRUNCATE` in migration scripts.
   - Any schema modification should be backwards-compatible.

4. **Foreign Keys**:
   - Foreign key columns should end with `_id` (e.g., `rep_id`, `doctor_id`).
   - Create explicit indexes on all foreign key columns.
