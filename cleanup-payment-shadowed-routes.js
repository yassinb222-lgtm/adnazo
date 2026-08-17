// Phase 9.3 — Payment Shadowed Routes Cleanup
// Removes inline payment routes from server.js that are now shadowed by modules
const fs = require('fs');

const serverJs = fs.readFileSync('server.js', 'utf8');
const lines = serverJs.split('\n');

// Route patterns to remove (all shadowed by payment modules)
const shadowedPatterns = [
  // Subscription routes
  'app.post("/api/subscription/subscribe"',
  'app.post("/api/cancel-subscription"',
  'app.post("/api/renew-subscription"',
  'app.post("/api/subscription/cancel"',
  'app.post("/api/subscribe"',
  // Payment routes (payment-service versions)
  'app.post("/api/payments/create"',
  'app.post("/api/payments/verify"',
  'app.post("/api/payments/cancel"',
  'app.post("/api/payments/refund"',
  'app.get("/api/admin/payments"',
  'app.get("/api/payments/my"',
  'app.get("/api/payments"',
  // Wallet routes
  'app.get("/api/wallet"',
  'app.post("/api/wallet/deposit"',
  'app.post("/api/wallet/withdraw"',
  'app.post("/api/wallet/transfer"',
  'app.get("/api/wallet/history"',
  // Vendor payout routes
  'app.post("/api/vendor/payout"',
  'app.get("/api/vendor/payouts"',
  // Revenue routes
  'app.post("/api/revenue-share"',
  // Recurring billing routes
  'app.post("/api/recurring-billing"',
  'app.get("/api/recurring-billing"',
  'app.post("/api/recurring-billing/:id/cancel"',
  'app.post("/api/recurring-billing/process"',
  // Invoice routes
  'app.post("/api/invoices"',
  'app.get("/api/invoices/list"',
  'app.post("/api/invoices/:id/pay"',
  // Financial reporting routes
  'app.get("/api/finance/analytics"',
  'app.get("/api/transactions"',
  'app.get("/api/currencies"',
  'app.get("/api/admin/finance"',
  'app.get("/api/exchange-rates"',
  'app.get("/api/providers"',
  // Payment method routes
  'app.get("/api/payment-methods"',
  'app.post("/api/payment-methods"',
  'app.delete("/api/payment-methods/:id"',
  'app.post("/api/payment-methods/:id/default"'
];

// Find route blocks: from route start to closing '});' or '});'
function findRouteBlocks(lines, pattern) {
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(pattern)) {
      // Find end of block (matching closing brace)
      let depth = 0;
      let end = i;
      for (let j = i; j < lines.length; j++) {
        const open = (lines[j].match(/\{/g) || []).length;
        const close = (lines[j].match(/\}/g) || []).length;
        depth += open - close;
        if (depth <= 0 && j > i) {
          end = j;
          break;
        }
      }
      blocks.push({ start: i, end });
    }
  }
  return blocks;
}

// Collect all blocks to remove
let allBlocks = [];
for (const pattern of shadowedPatterns) {
  const blocks = findRouteBlocks(lines, pattern);
  allBlocks = allBlocks.concat(blocks);
}

// Sort by start descending and remove
allBlocks.sort((a, b) => b.start - a.start);
let removed = 0;
for (const block of allBlocks) {
  // Check if already removed (overlapping)
  if (block.start >= 0 && block.end < lines.length) {
    lines.splice(block.start, block.end - block.start + 1);
    removed++;
  }
}

// Write back
fs.writeFileSync('server.js', lines.join('\n'));
console.log(`Removed ${removed} shadowed payment route blocks`);
console.log(`Server.js lines: ${lines.length}`);