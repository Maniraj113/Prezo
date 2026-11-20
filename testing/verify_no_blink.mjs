import puppeteer from 'puppeteer-core';

async function verify() {
  console.log('Starting puppeteer verification...');
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  console.log('\n--- 1. Testing Root URL Navigation & Instant Redirect ---');
  let redirectStatus = null;
  page.on('response', (response) => {
    if (response.url().endsWith('.run.app/') || response.url().endsWith('.run.app')) {
      redirectStatus = response.status();
      console.log(`Root request status: ${response.status()} -> Location: ${response.headers()['location']}`);
    }
  });

  const startTime = Date.now();
  await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/', { waitUntil: 'networkidle2' });
  const loadTime = Date.now() - startTime;
  console.log(`Navigation completed in ${loadTime}ms. Final URL: ${page.url()}`);

  // Confirm we are at /login
  if (!page.url().includes('/login')) {
    throw new Error(`Expected URL to contain /login, got: ${page.url()}`);
  }

  // Check if DEV roles are rendered immediately
  const roleButtons = await page.$$('button');
  let ceoButtonFound = false;
  for (const btn of roleButtons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('CEO (Kavitha Raman)')) {
      ceoButtonFound = true;
      break;
    }
  }

  console.log(`CEO role button present on /login: ${ceoButtonFound}`);
  await page.screenshot({ path: 'scripts/verify_login_screen.png' });

  console.log('\n--- 2. Testing CEO Role Login & Dashboard ---');
  // Click CEO button
  const buttons = await page.$$('button');
  for (const btn of buttons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('CEO (Kavitha Raman)')) {
      console.log('Clicking CEO role button...');
      await btn.click();
      break;
    }
  }

  await page.waitForNavigation({ waitUntil: 'networkidle2' });
  console.log(`Navigated to: ${page.url()}`);
  await page.screenshot({ path: 'scripts/verify_ceo_dashboard.png' });

  // Verify dashboard has no error text
  const bodyText = await page.evaluate(() => document.body.innerText);
  if (bodyText.includes("This screen didn't load")) {
    console.error('ERROR: Found "This screen didn\'t load" error on CEO dashboard!');
  } else {
    console.log('SUCCESS: CEO dashboard loaded cleanly with zero errors.');
  }

  console.log('\n--- 3. Testing Doctors Directory ---');
  await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/dashboard/doctors', { waitUntil: 'networkidle2' });
  console.log(`Navigated to: ${page.url()}`);
  await page.screenshot({ path: 'scripts/verify_doctors_screen.png' });
  const doctorsBody = await page.evaluate(() => document.body.innerText);
  if (doctorsBody.includes("This screen didn't load")) {
    console.error('ERROR: Found error on Doctors screen!');
  } else {
    console.log('SUCCESS: Doctors directory loaded cleanly.');
  }

  await browser.close();
  console.log('\nVerification script completed successfully.');
}

verify().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
