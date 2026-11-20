import puppeteer from 'puppeteer-core';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function diagnose() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  
  const consoleLogs = [];
  page.on('console', msg => consoleLogs.push(`[CONSOLE ${msg.type()}]: ${msg.text()}`));
  page.on('pageerror', err => consoleLogs.push(`[PAGE ERROR]: ${err.toString()}`));
  
  const responses = [];
  page.on('response', res => responses.push(`${res.status()} ${res.url()}`));

  console.log('Navigating to root URL...');
  try {
    const res = await page.goto('https://prezo-app-1093797978925.asia-south1.run.app', { waitUntil: 'networkidle0', timeout: 15000 });
    console.log('Final URL:', page.url());
    console.log('Status:', res ? res.status() : 'no response');
    const title = await page.title();
    console.log('Title:', title);
    const content = await page.content();
    console.log('HTML length:', content.length);
    console.log('HTML preview:', content.slice(0, 1000));
    await page.screenshot({ path: 'scripts/root_test.png' });
  } catch (e) {
    console.error('Error during goto:', e.message);
    console.log('Current URL after error:', page.url());
    await page.screenshot({ path: 'scripts/root_error.png' });
  }

  console.log('\n--- Console Logs ---');
  console.log(consoleLogs.join('\n'));

  console.log('\n--- HTTP Responses ---');
  console.log(responses.slice(0, 20).join('\n'));

  await browser.close();
}

diagnose();
