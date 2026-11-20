import puppeteer from 'puppeteer-core';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testLoop() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  
  // Set an arbitrary or expired dev token cookie to test the exact condition
  await page.setCookie({
    name: 'dev_auth_token',
    value: 'invalid-or-old-token',
    domain: 'prezo-app-1093797978925.asia-south1.run.app',
    path: '/'
  });

  const urls = [];
  page.on('response', res => {
    if (res.status() >= 300 && res.status() < 400) {
      urls.push(`REDIRECT [${res.status()}]: ${res.url()} -> ${res.headers()['location']}`);
    } else {
      urls.push(`[${res.status()}]: ${res.url()}`);
    }
  });

  console.log('Testing navigation with cookie...');
  try {
    await page.goto('https://prezo-app-1093797978925.asia-south1.run.app/', { waitUntil: 'load', timeout: 10000 });
  } catch (e) {
    console.log('Caught navigation event:', e.message);
  }

  console.log('Total responses/redirects:', urls.length);
  console.log(urls.slice(0, 30).join('\n'));
  console.log('Final URL:', page.url());

  await browser.close();
}

testLoop();
