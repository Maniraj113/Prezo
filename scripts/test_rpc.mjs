import { createClient } from '@supabase/supabase-js';

const customFetch = (url, options = {}) => {
  const newUrl = url.toString().replace('/rest/v1/', '/');
  const headers = new Headers(options.headers || {});
  headers.delete('Authorization');
  headers.delete('apikey');
  return fetch(newUrl, { ...options, headers });
};

const supabase = createClient('https://prezo-postgrest-1093797978925.asia-south1.run.app', 'dummy-key', {
  global: { fetch: customFetch },
  auth: { persistSession: false }
});

async function run() {
  const { data, error } = await supabase.rpc('app_doctor_page', {
    p_tenant_id: 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac',
    p_scope_rep_ids: null,
    p_visitor_ids: null,
    p_month_start: '2026-11-01T00:00:00+05:30',
    p_month_end: '2026-11-30T23:59:59+05:30',
    p_sales_start: '2026-11-01',
    p_sales_end: '2026-11-30',
    p_today: '2026-11-19',
    p_overdue_days: 15,
    p_default_division: 'Alpha',
    p_division: null,
    p_manager_id: null,
    p_rep_id: null,
    p_classification: null,
    p_status: null,
    p_search: null,
    p_sort: 'name',
    p_limit: 20,
    p_offset: 0,
  });

  console.log('Error:', error);
  console.log('Data:', data);
}

run().catch(console.error);
