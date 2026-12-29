import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4697';
const evidence = 'output/checkout-social';
const rates = { available:false, rates:null, supportedCurrencies:['INR'], suggestedCurrency:'INR' };
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});

const sdk = `
window.Razorpay = class {
  constructor(options) { this.options = options; }
  on(event, callback) { this[event] = callback; }
  close() {}
  open() {
    if (document.querySelector('dialog[open]')) throw new Error('Native review dialog still owns the top layer');
    if (window.simulateOpenFailure) { window.simulateOpenFailure = false; throw new Error('Fixture opening failure'); }
    if (window.simulateStalledFrame) {
      document.querySelector('#root').inert = true;
      return;
    }
    const sheet = document.createElement('section');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', 'Razorpay UI simulation');
    sheet.style.cssText = 'position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:#2b123a99;padding:12px;font:16px system-ui';
    sheet.innerHTML = '<div style="background:white;border-radius:18px;max-width:420px;width:100%;padding:24px;color:#400847;box-shadow:0 20px 70px #13091f66"><div style="color:#71445e;font-size:12px;font-weight:700">LOCAL UI SIMULATION</div><h2 style="font-size:24px;margin:10px 0">Razorpay Checkout</h2><p style="margin-bottom:20px">DociPDF &middot; 10 pages &middot; &#8377;99</p><label for="fixture-payment">Test input</label><input id="fixture-payment" style="display:block;border:1px solid #cdadcb;border-radius:8px;width:100%;padding:10px;margin:5px 0 14px" placeholder="No payment data required"><div style="display:flex;gap:12px;flex-wrap:wrap"><button id="fixture-success" style="background:#400847;color:#fff;border-radius:8px;padding:8px 12px">Simulate result</button><button id="fixture-fail">Simulate failure</button><button id="fixture-close">Close</button></div></div>';
    document.body.append(sheet);
    sheet.querySelector('input').focus();
    sheet.querySelector('#fixture-close').onclick = () => { sheet.remove(); this.options.modal.ondismiss(); };
    sheet.querySelector('#fixture-fail').onclick = () => { this['payment.failed'](); };
    sheet.querySelector('#fixture-success').onclick = () => {
      sheet.remove();
      const payment = {razorpay_order_id:this.options.order_id,razorpay_payment_id:'pay_fixture',razorpay_signature:'fixture'};
      this.options.handler(payment);
      this.options.handler(payment);
      this.options.modal.ondismiss();
    };
    this.render();
  }
};`;

async function checkoutPage(width) {
  const page = await browser.newPage({ viewport: {width,height:880}, reducedMotion:'reduce' });
  page.setDefaultTimeout(18000);
  await page.addInitScript(() => sessionStorage.setItem('hay_pdf_intro_seen','1'));
  let orders=0, calls=0, sdkFailures=0, orderFailures=0, verifyFailures=0;
  const errors=[];
  page.on('pageerror', err=>errors.push(err.message));
  await page.route('**/*', async route => {
    const u=new URL(route.request().url());
    if(u.origin==='https://checkout.razorpay.com') {
      if (sdkFailures-- > 0) return route.abort();
      return route.fulfill({contentType:'application/javascript',body:sdk});
    }
    if(u.origin!==origin) return route.abort();
    if (u.pathname==='/api/integrations/status') return route.fulfill({json:{razorpayConfigured:true,razorpayTestMode:true}});
    if (u.pathname==='/api/payments/razorpay/order') {
      orders++;
      const req=route.request().postDataJSON();
      assert.equal(req.pageQuantity,10);
      assert.equal(req.expectedAmountInr,99);
      if (orderFailures-- > 0) return route.fulfill({status:503,json:{error:'Staging order fixture unavailable.'}});
      return route.fulfill({json:{checkoutId:'chk_fixture',razorpayOrderId:'order_fixture'+orders,keyId:'rzp_test_fixture',amountPaise:9900,currency:'INR',amountInr:99,itemName:'10 PDF pages',validityLabel:'Page allowance'}});
    }
    if (u.pathname==='/api/payments/razorpay/verify') {
      calls++;
      if (verifyFailures-- > 0) return route.abort('failed');
      return route.fulfill({json:{status:'Confirmed',itemName:'10 PDF pages',itemType:'pay_as_you_go'}});
    }
    if (/^\/assets\/PricingPage-.+\.js$/.test(u.pathname)) {
      const r=await route.fetch();
      const body=await r.text();
      const patched=body.replace(/(pricingHighlight:\w+,platformConfig:\w+\})=(\w+\(\)),/, '$1={...$2,authReady:true,user:{uid:"test-checkout",email:"",getIdToken:async()=>"fixture-token"}},');
      assert.notEqual(body,patched,'bind checkout to a local test buyer');
      return route.fulfill({response:r,body:patched});
    }
    if(u.pathname==='/api/exchange-rates') return route.fulfill({json:rates});
    if(u.pathname.startsWith('/api/')) return route.fulfill({json:{}});
    return route.continue();
  });
  await page.goto(origin+'/pricing',{waitUntil:'commit'});
  const review=page.getByRole('dialog',{name:'Review your purchase'});
  const proceed=review.getByRole('button',{name:'Continue to Razorpay'});
  const sheet=page.getByRole('dialog',{name:'Razorpay UI simulation'});
  const startReview=async()=>{
    await page.getByRole('button',{name:'Review page purchase',exact:true}).click().catch(async err=>{ console.log('Browser diagnostics', errors, (await page.locator('body').innerText()).slice(0,470)); throw err; });
    await review.getByText('\u20b999',{exact:true}).waitFor();
  };
  const pick=async()=>{
    await proceed.click();
    await sheet.waitFor();
    assert.equal(await page.locator('dialog[open]').count(),0);
  };
  if (width===1440) {
    await startReview();
    await review.screenshot({path:evidence+'/review-99.png'});
    sdkFailures=1;
    await proceed.click();
    await review.getByText(/Unable to load Razorpay Checkout/).waitFor();
    assert.equal(orders,0);
    orderFailures=1;
    await proceed.click();
    await review.getByText('Staging order fixture unavailable.').waitFor();
    await page.evaluate(()=>{window.simulateOpenFailure=true;});
    await proceed.click();
    await review.getByText('Unable to open Razorpay Checkout. Please try again.').waitFor();
    assert.equal(orders,2);
    await proceed.evaluate(el=>{el.click();el.click();el.click();});
    await sheet.waitFor();
    assert.equal(orders,2);
    assert.equal(await page.locator('dialog[open]').count(),0);
  } else {
    await startReview();
    await pick();
    assert.equal(orders,1);
  }
  await sheet.getByRole('textbox',{name:'Test input'}).fill('Keyboard interaction works');
  assert.equal(calls,0);
  await page.screenshot({path:evidence+'/checkout-'+(width===1440?'desktop':'mobile')+'-simulation.png'});
  if (width === 390) {
    await sheet.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByText('Checkout closed. Your existing balance is unchanged.',{exact:true}).waitFor();
    await startReview();
    await pick();
  }
  await sheet.getByRole('button',{name:'Simulate failure'}).click();
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByText('Payment failed. You can try again from Pricing.',{exact:true}).waitFor();
  await startReview();
  const countBefore=orders;
  await proceed.evaluate(el=>{el.click();el.click();});
  await sheet.waitFor();
  assert.equal(orders,countBefore+1);
  verifyFailures=1;
  await sheet.getByRole('button',{name:'Simulate result'}).click();
  const retry=page.getByRole('button',{name:'Check payment again'});
  await page.getByText('Payment could not be confirmed yet. Check the same payment before trying again.',{exact:true}).waitFor();
  assert.equal(calls,1);
  assert.equal(new URL(page.url()).pathname,'/pricing');
  await retry.click();
  await page.getByText('Payment confirmed for 10 PDF pages.',{exact:true}).waitFor();
  assert.equal(calls,2);
  assert.deepEqual(errors,[]);
  if (width === 390) {
    // Simulate an HTTP failure before the SDK iframe can render or process close().
    await page.goto(origin+'/pricing',{waitUntil:'domcontentloaded'});
    await page.evaluate(() => { window.simulateStalledFrame = true; window.scrollTo(0, 0); });
    await startReview();
    await proceed.click();
    await page.locator('#root[inert]').waitFor({ state: 'attached' });
    const attempts = orders;
    const recovery = page.getByRole('dialog', { name: 'Razorpay checkout didn’t load' });
    await recovery.waitFor({ timeout: 25_000 });
    await page.keyboard.press('Escape');
    assert.equal(await recovery.isVisible(), true);
    await recovery.screenshot({path:evidence+'/checkout-stalled-simulation.png'});
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      recovery.getByRole('link', { name: 'Reload Pricing' }).click(),
    ]);
    await page.getByRole('button', { name: 'Review page purchase', exact: true }).waitFor();
    assert.equal(orders, attempts);
    assert.equal(calls, 2);
  }
  await page.close();
  console.log('Checkout lifecycle passed at '+width+'px.');
}

async function footerPage(width) {
  const page=await browser.newPage({viewport:{width,height:880},reducedMotion:'reduce'});
  page.setDefaultTimeout(16000);
  await page.addInitScript(()=>sessionStorage.setItem('hay_pdf_intro_seen','1'));
  await page.context().route('**/*',route=>{
    const u=new URL(route.request().url());
    if (u.origin===origin && u.pathname==='/api/exchange-rates') return route.fulfill({json:rates});
    if (u.origin===origin) return u.pathname.startsWith('/api/')?route.fulfill({json:{}}):route.continue();
    if (u.origin==='https://instagram.com'||u.origin==='https://facebook.com') return route.fulfill({body:'Social destination fixture'});
    return route.abort();
  });
  await page.goto(origin+'/pricing',{waitUntil:'commit'});
  const footer=page.locator('footer');
  await footer.scrollIntoViewIfNeeded();
  const links=footer.locator('a[aria-label*="DociPDF on"]');
  assert.equal(await links.count(),2);
  const social=links.first().locator('..');
  await social.scrollIntoViewIfNeeded();
  for(const [index,href] of ['https://instagram.com/doci_pdf','https://facebook.com/61597563058979'].entries()){
    const link=links.nth(index);
    assert.equal(await link.getAttribute('href'),href);
    assert.equal(await link.getAttribute('target'),'_blank');
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
    assert.equal(await link.locator('svg path').count(),1);
    await link.focus();
    const popup=page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    const tab=await popup;
    await tab.waitForURL(href,{waitUntil:'commit'});
    await tab.close();
  }
  const [instagram, facebook] = await Promise.all([links.nth(0).boundingBox(),links.nth(1).boundingBox()]);
  assert.equal(instagram.y, facebook.y, 'official icons should stay on one row');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await footer.getByRole('link',{name:'Privacy Policy',exact:true}).count(),1);
  if (width!==768) await social.locator('../..').screenshot({path:evidence+'/footer-'+(width===1440?'desktop':'mobile')+'.png'});
  await page.close();
  console.log('Footer links, keyboard and new tabs passed at '+width+'px.');
}

try {
  if (process.argv.includes('--footer-only')) {
    for(const width of [390,768,1440]) await footerPage(width);
  } else {
    await checkoutPage(1440);
    await checkoutPage(390);
    for(const width of [390,768,1440]) await footerPage(width);
  }
} finally {
  await browser.close();
}


