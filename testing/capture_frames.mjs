import puppeteer from 'puppeteer-core';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function captureFrames() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  const events = [];
  page.on('framenavigated', frame => events.push(`[FRAME NAVIGATED]: ${frame.url()}`));
  page.on('request', req => events.push(`[REQ ${req.resourceType()}]: ${req.url()}`));

  console.log('Starting navigation to root URL...');
  
  // Navigate without waiting to record the visual timeline
  const navPromise = page.goto('https://prezo-app-1093797978925.asia-south1.run.app', { waitUntil: 'networkidle2' });

  for (let i = 0; i < 15; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      await page.screenshot({ path: `scripts/frame_${i}.png` });
      events.push(`Captured frame_${i} at ${i * 200}ms, url: ${page.url()}`);
    } catch (e) {
      events.push(`Failed frame_${i}: ${e.message}`);
    }
  }

  await navPromise;
  await page.screenshot({ path: `scripts/frame_final.png` });

  console.log('\n--- Timeline of Events ---');
  console.log(events.join('\n'));

  await browser.close();
}

captureFrames();
