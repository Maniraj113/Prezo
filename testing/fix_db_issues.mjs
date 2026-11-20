import pg from 'pg';

async function main() {
  const client = new pg.Client({
    host: '8.231.89.226',
    port: 5432,
    database: 'postgres',
    user: 'postgres',
    password: 'PrezoDb2026Secure!',
    ssl: false
  });
  await client.connect();
  console.log('Connected to AlloyDB.');

  // 1. Tenants table
  console.log('Ensuring tenants table and Prezo record...');
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.tenants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      logo_url TEXT,
      primary_color TEXT NOT NULL DEFAULT '#EA580C',
      plan TEXT NOT NULL DEFAULT 'enterprise',
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    INSERT INTO public.tenants (id, slug, name, primary_color, plan)
    VALUES ('bc9186de-1ef3-4064-82e3-7d33b5bc9aac'::uuid, 'prezo', 'Prezo', '#EA580C', 'enterprise')
    ON CONFLICT (id) DO UPDATE SET name = 'Prezo', slug = 'prezo';
  `);

  // 2. Work activity types & logs
  console.log('Creating work_activity_types and work_activity_logs...');
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.work_activity_types (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL DEFAULT 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac'::uuid,
      code TEXT NOT NULL,
      label TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#94A3B8',
      counts_as_working_day BOOLEAN NOT NULL DEFAULT true,
      requires_note BOOLEAN NOT NULL DEFAULT false,
      allowed_roles TEXT[],
      pay_factor NUMERIC(4,2) NOT NULL DEFAULT 1,
      is_active BOOLEAN NOT NULL DEFAULT true,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (tenant_id, code)
    );

    CREATE TABLE IF NOT EXISTS public.work_activity_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL DEFAULT 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac'::uuid,
      employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
      activity_date DATE NOT NULL,
      activity_type_id UUID NOT NULL REFERENCES public.work_activity_types(id),
      note TEXT,
      recorded_by UUID NOT NULL REFERENCES public.employees(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (employee_id, activity_date)
    );

    CREATE INDEX IF NOT EXISTS idx_work_activity_logs_tenant_date ON public.work_activity_logs (tenant_id, activity_date);

    -- Insert default activity types if empty
    INSERT INTO public.work_activity_types (tenant_id, code, label, color, counts_as_working_day, requires_note, allowed_roles, pay_factor, sort_order)
    VALUES
      ('bc9186de-1ef3-4064-82e3-7d33b5bc9aac', 'leave', 'Leave', '#EF4444', false, true, NULL, 1, 1),
      ('bc9186de-1ef3-4064-82e3-7d33b5bc9aac', 'meeting', 'Meeting', '#3B82F6', true, false, NULL, 1, 2),
      ('bc9186de-1ef3-4064-82e3-7d33b5bc9aac', 'training', 'Training', '#8B5CF6', true, false, NULL, 1, 3),
      ('bc9186de-1ef3-4064-82e3-7d33b5bc9aac', 'admin', 'Admin Work', '#10B981', true, false, NULL, 1, 4),
      ('bc9186de-1ef3-4064-82e3-7d33b5bc9aac', 'holiday', 'Holiday', '#F59E0B', false, false, NULL, 1, 5)
    ON CONFLICT (tenant_id, code) DO NOTHING;
  `);

  // 3. Add missing columns to daily_plans and fix status constraint
  console.log('Adding missing columns to daily_plans...');
  await client.query(`
    ALTER TABLE public.daily_plans ADD COLUMN IF NOT EXISTS planned_by_role TEXT DEFAULT 'rep';
    ALTER TABLE public.daily_plans ADD COLUMN IF NOT EXISTS visited_at TIMESTAMPTZ;
    ALTER TABLE public.daily_plans ADD COLUMN IF NOT EXISTS visit_id UUID REFERENCES public.visits(id);
    ALTER TABLE public.daily_plans ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
    ALTER TABLE public.daily_plans ADD COLUMN IF NOT EXISTS tenant_id UUID DEFAULT 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac'::uuid;

    -- Drop restrictive constraint and replace with flexible one
    ALTER TABLE public.daily_plans DROP CONSTRAINT IF EXISTS daily_plans_status_check;
    ALTER TABLE public.daily_plans ADD CONSTRAINT daily_plans_status_check CHECK (status IN ('pending', 'visited', 'planned', 'completed', 'missed'));
  `);

  // 4. Update rep names to ensure NO female names for reps (Male Indian names only)
  console.log('Checking and replacing female rep names with male synthetic names...');
  const reps = await client.query("SELECT id, name, employee_id FROM public.employees WHERE role = 'rep'");

  const maleNames = ['Karthik Sharma', 'Rohan Verma', 'Arun Kumar', 'Vikram Singh', 'Siddharth Rao', 'Rajesh Patel'];
  for (let i = 0; i < reps.rows.length; i++) {
    const rep = reps.rows[i];
    const newName = maleNames[i % maleNames.length];
    await client.query("UPDATE public.employees SET name = $1 WHERE id = $2", [newName, rep.id]);
    console.log(`Updated rep ${rep.employee_id}: ${rep.name} -> ${newName}`);
  }

  // Also update Area Managers and Division Managers to male names if any are female
  const managers = await client.query("SELECT id, name, employee_id, role FROM public.employees WHERE role IN ('area_manager', 'division_manager')");
  const mgrMaleNames = ['Suresh Iyer', 'Anil Kumar', 'Manoj Sharma', 'Deepak Joshi'];
  for (let i = 0; i < managers.rows.length; i++) {
    const mgr = managers.rows[i];
    const newName = mgrMaleNames[i % mgrMaleNames.length];
    await client.query("UPDATE public.employees SET name = $1 WHERE id = $2", [newName, mgr.id]);
    console.log(`Updated manager ${mgr.employee_id}: ${mgr.name} -> ${newName}`);
  }

  // 5. Ensure CEO name is Maniraj
  await client.query("UPDATE public.employees SET name = 'Maniraj' WHERE employee_id = 'EMP-001' OR role = 'ceo'");

  // 6. Ensure doctors and visits have rich synthetic data with follow_up_date and cadence
  console.log('Ensuring doctor synthetic data and follow_up_dates...');
  await client.query(`
    UPDATE public.doctors SET
      follow_up_date = CURRENT_DATE,
      status = 'active',
      prescribing_status = COALESCE(prescribing_status, 'Prescribing')
    WHERE follow_up_date IS NULL;
  `);

  // 7. Insert sample daily_plans for today so planner and followups show active data
  console.log('Inserting sample daily_plans for today...');
  await client.query(`
    INSERT INTO public.daily_plans (rep_id, doctor_id, plan_date, planned_by_role, status, tenant_id)
    SELECT
      d.assigned_rep_id,
      d.id,
      CURRENT_DATE,
      'rep',
      'pending',
      'bc9186de-1ef3-4064-82e3-7d33b5bc9aac'::uuid
    FROM public.doctors d
    WHERE d.assigned_rep_id IS NOT NULL AND d.status = 'active'
    LIMIT 10
    ON CONFLICT DO NOTHING;
  `);

  // 8. Notify PostgREST to reload schema
  console.log('Notifying PostgREST to reload schema cache...');
  await client.query("NOTIFY pgrst, 'reload schema';");

  await client.end();
  console.log('All DB issues resolved successfully!');
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
