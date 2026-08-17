// Phase 9.6 — Enterprise Shadowed Routes Cleanup
const fs = require('fs');

const serverJs = fs.readFileSync('server.js', 'utf8');
const lines = serverJs.split('\n');

const shadowedPatterns = [
  'app.post("/api/crm/customers"',
  'app.get("/api/crm/customers"',
  'app.post("/api/crm/leads"',
  'app.get("/api/crm/leads"',
  'app.post("/api/support/tickets"',
  'app.get("/api/support/tickets"',
  'app.post("/api/hr/employees"',
  'app.get("/api/hr/employees"',
  'app.post("/api/tasks"',
  'app.get("/api/tasks"',
  'app.get("/api/taxes"',
  'app.get("/api/regions"',
  'app.get("/api/admin/global"',
  'app.get("/api/erp/dashboard"'
];

function findRouteBlocks(lines, pattern) {
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(pattern)) {
      let depth = 0;
      let end = i;
      for (let j = i; j < lines.length; j++) {
        const open = (lines[j].match(/\{/g) || []).length;
        const close = (lines[j].match(/\}/g) || []).length;
        depth += open - close;
        if (depth <= 0 && j > i) { end = j; break; }
      }
      blocks.push({ start: i, end });
    }
  }
  return blocks;
}

let allBlocks = [];
for (const pattern of shadowedPatterns) {
  allBlocks = allBlocks.concat(findRouteBlocks(lines, pattern));
}

allBlocks.sort((a, b) => b.start - a.start);
let removed = 0;
for (const block of allBlocks) {
  if (block.start >= 0 && block.end < lines.length) {
    lines.splice(block.start, block.end - block.start + 1);
    removed++;
  }
}

fs.writeFileSync('server.js', lines.join('\n'));
console.log(`Removed ${removed} shadowed enterprise route blocks`);
console.log(`Server.js lines: ${lines.length}`);