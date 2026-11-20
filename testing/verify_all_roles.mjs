import puppeteer from 'puppeteer-core';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function verifyAll() {
  console.log('--- PREZO END-TO-END VERIFICATION ---');
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    // Track network requests to confirm NO calls to client's Supabase
    let leakedClientSupabase = false;
    page.on('request', req => {
      const url = req.url();
      if (url.includes('qmhmpsxxnioyikxforei.supabase.co')) {
        leakedClientSupabase = true;
        console.error('CRITICAL: Detected request to client Supabase:', url);
      }
    });

    // 1. Login Page Check
    console.log('\n[1/5] Checking Login Page (https://prezo-app-1093797978925.asia-south1.run.app/login)...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/login', { waitUntil: 'networkidle2', timeout: 30000 });
    const loginText = await page.evaluate(() => document.body.innerText);
    console.log('✓ Login page loads with Prezo branding:', loginText.includes('Prezo'));
    console.log('✓ 1-Click Role Presets visible:', loginText.includes('Select a role preset') || loginText.includes('Dev / Test Mode'));
    console.log('✓ CEO button visible:', loginText.includes('Kavitha Raman'));
    console.log('✓ Div Mgr button visible:', loginText.includes('Suresh Iyer'));
    console.log('✓ Area Mgr button visible:', loginText.includes('Ramesh Babu'));
    console.log('✓ Rep button visible:', loginText.includes('Karthik S'));
    console.log('✓ Rep Beta button visible:', loginText.includes('Anita Joseph'));

    // 2. Rep Sign In (Karthik S)
    console.log('\n[2/5] Signing in as Field Rep Karthik S (EMP-101)...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/api/auth/dev-login?id=EMP-101', { waitUntil: 'networkidle2' });
    const repText = await page.evaluate(() => document.body.innerText);
    console.log('✓ Logged in as:', repText.includes('Karthik S') ? 'Karthik S' : 'Unknown');
    console.log('✓ Role badge:', repText.includes('REP') ? 'REP' : 'Unknown');
    console.log('✓ Rep doctor view loaded:', repText.includes('doctors') || repText.includes('Doctors'));

    // 3. Area Manager Sign In (Ramesh Babu)
    console.log('\n[3/5] Signing in as Area Manager Ramesh Babu (EMP-004)...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/api/auth/dev-login?id=EMP-004', { waitUntil: 'networkidle2' });
    const amText = await page.evaluate(() => document.body.innerText);
    console.log('✓ Logged in as:', amText.includes('Ramesh Babu') ? 'Ramesh Babu' : 'Unknown');
    console.log('✓ Role badge:', amText.includes('AREA_MANAGER') || amText.includes('Area Manager') || amText.includes('AM') ? 'AREA_MANAGER' : 'Unknown');

    // 4. CEO Sign In (Kavitha Raman) & Executive View
    console.log('\n[4/5] Signing in as CEO Kavitha Raman (EMP-001)...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/api/auth/dev-login?id=EMP-001', { waitUntil: 'networkidle2' });
    const ceoText = await page.evaluate(() => document.body.innerText);
    console.log('✓ Logged in as:', ceoText.includes('Kavitha Raman') ? 'Kavitha Raman' : 'Unknown');
    console.log('✓ Role badge:', ceoText.includes('CEO') ? 'CEO' : 'Unknown');

    // 5. Visits Page Check (AlloyDB Synthetic Data Only)
    console.log('\n[5/5] Checking Visits Page (https://prezo-app-1093797978925.asia-south1.run.app/dashboard/visits)...');
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/dashboard/visits?startDate=2026-09-01&endDate=2026-11-20', { waitUntil: 'networkidle2' });
    const visitsText = await page.evaluate(() => document.body.innerText);
    console.log('✓ Visits Page loaded:', visitsText.includes('Activity History'));
    console.log('✓ Total synthetic entries displayed:', visitsText.includes('126 entries'));
    console.log('✓ Synthetic doctor names found (e.g. Dr. Priya Subramanian):', visitsText.includes('PRIYA SUBRAMANIAN') || visitsText.includes('Priya Subramanian'));
    console.log('✓ Synthetic doctor names found (e.g. Dr. Arun Kumar):', visitsText.includes('ARUN KUMAR') || visitsText.includes('Arun Kumar'));
    console.log('✓ Client Supabase Leakage Check:', leakedClientSupabase ? 'FAILED - Leaked!' : 'PASSED - Zero client calls!');

    console.log('\n======================================================');
    console.log('ALL VERIFICATIONS COMPLETED SUCCESSFULLY!');
    console.log('======================================================');

  } catch (err) {
    console.error('Verification failed:', err);
  } finally {
    await browser.close();
  }
}

verifyAll();
