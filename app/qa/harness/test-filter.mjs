const checks = (t) => ({
  empty: !t.trim(),
  long: t.length > 240,
  json: t.startsWith('{') || t.startsWith('['),
  stack: /\bat\s+\S+\s*\(/.test(t),
  url: /https?:\/\/|www\./i.test(t),
  path: /\/src\/|\/node_modules\/|[a-z]:\\/i.test(t),
  err: /^\w*Error:|^\s*Error\b/.test(t),
  sdk: /@firebase|firebase:|firestore|\bauth\/[a-z-]+\b/i.test(t),
  code: /\bE[A-Z]{4,}\b|status code \d{3}|http[ /]?\d{3}/i.test(t),
  num: /^\d{5,}(:\s*)?$/.test(t),
});
for (const t of ['Enter some text before converting.', 'Please enter your name (at least 2 characters).', 'Select at least one valid page to extract.', 'Crop margin must be a number between 5 and 120 points.']) {
  console.log(JSON.stringify(t), checks(t));
}