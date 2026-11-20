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
  const { data, error } = await supabase.rpc('app_ceo_people', {
    p_tenant_id: 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac',
    p_month_start: '2026-11-01T00:00:00+05:30',
    p_month_end: '2026-11-30T23:59:59+05:30',
    p_commit_start: null,
    p_commit_end: null
  });

  console.log('app_ceo_people Error:', error);
  console.log('app_ceo_people count:', data ? data.length : 0);
  if (data && data.length > 0) {
    console.log('First 2 rows:', data.slice(0, 2));
  }
}

run().catch(console.error);
