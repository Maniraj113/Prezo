import puppeteer from 'puppeteer-core';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testDashboard() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  const events = [];
  page.on('console', msg => events.push(`[CONSOLE]: ${msg.text()}`));
  page.on('pageerror', err => events.push(`[ERROR]: ${err.toString()}`));

  console.log('1. Logging in as CEO (EMP-001)...');
  await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/api/auth/dev-login?id=EMP-001', { waitUntil: 'networkidle2' });
  console.log('URL after login:', page.url());

  const content = await page.evaluate(() => document.body.innerText);
  console.log('Dashboard content preview:\n', content.slice(0, 600));

  await page.screenshot({ path: 'scripts/dashboard_ceo.png' });

  console.log('\n--- Events ---');
  console.log(events.join('\n'));

  await browser.close();
}

testDashboard();
