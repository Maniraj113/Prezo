# TypeScript & Supabase Best Practices: Understanding & Preventing 'never' Errors

This document explains why the `never` type error occurred on Supabase tables and provides clear guidelines for developers on how to prevent it from happening again.

---

## 🔍 The Core Technical Reason

In TypeScript, **type aliases** and **interfaces** behave differently regarding **Index Signatures** and **Structural Compatibility**.

### 1. The Supabase Generic Constraint
Supabase's client types (specifically within `@supabase/postgrest-js`) type all table rows using a generic type parameter that must extend `GenericTable`:

```typescript
export type GenericTable = {
  Row: Record<string, unknown>      // <-- Crucial constraint!
  Insert: Record<string, unknown>
  Update: Record<string, unknown>
  Relationships: GenericRelationship[]
}
```

This requires the `Row` type of any table to be compatible with `Record<string, unknown>`.

---

### 2. The Difference Between `type` and `interface`

TypeScript uses a structural type system, but treats `interface` and `type` differently when it comes to index signatures:

#### ❌ Why `interface` Fails
An `interface` represents an open-ended, named object shape. By design, **interfaces do not receive implicit index signatures**. 

If you define:
```typescript
export interface Employee {
  id: string
  name: string
}
```
TypeScript **does not** assume `Employee` can be indexed by arbitrary strings. Therefore, TypeScript decides that:
* `Employee` **is not assignable** to `Record<string, unknown>`.
* Because it's not assignable, Supabase’s generic resolver falls back to `never` for that table's row type.
* Once the row type is `never`, queries like `.from('employees')` return `never[]`, causing errors like `Property 'name' does not exist on type 'never'`.

####  Why `type` Succeeds
A `type` alias represents a closed, evaluated object type. **Type aliases receive implicit index signatures** based on their declared properties.

If you define:
```typescript
export type Employee = {
  id: string
  name: string
}
```
TypeScript evaluates this alias and determines that it **is fully assignable** to `Record<string, unknown>`, satisfying the Supabase constraint perfectly.

---

## 🛠️ How to Avoid This in the Future

To prevent this class of errors when modifying or expanding the database schema, adhere to the following best practices:

### Rule 1: Always Use `type` for Database Rows
Never use `interface` to define types representing database rows or parameters passed to the Supabase client. Always use `type`:

```typescript
// ❌ AVOID:
export interface Product { ... }

//  USE:
export type Product = { ... }
```

### Rule 2: Rely on Supabase's CLI for Schema Generation
Instead of manually typing database schemas, use the Supabase CLI to generate the exact database types directly from your PostgreSQL schema. This guarantees compatibility.

Run the following command to regenerate the types:
```bash
npx supabase gen types typescript --project-id <your-project-id> > src/types/database.ts
```

### Rule 3: Use Derivation Over Manual Redefinition
Instead of manually typing models in `database.ts` (which can get out of sync or introduce type compatibility bugs), derive your types directly from the generated `Database` type using TypeScript's utility types:

```typescript
import { Database } from './database'

// Automatically derives the exact type for the employees row:
export type Employee = Database['public']['Tables']['employees']['Row']
export type NewEmployee = Database['public']['Tables']['employees']['Insert']
```

This ensures that any database migrations applied to Supabase automatically cascade into your TypeScript types without manual, error-prone duplication.
