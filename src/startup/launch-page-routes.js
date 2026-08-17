/**
 * Launch Page Routes — Phase 6
 *
 * Serves legal and company pages at root URLs expected by footer, sitemap, and platform reviews.
 */
const path = require('path');
const fs = require('fs');

const LAUNCH_PAGES = [
  { paths: ['/privacy.html', '/privacy'], file: 'public/pages/privacy.html' },
  { paths: ['/terms.html', '/terms'], file: 'public/pages/terms.html' },
  { paths: ['/cookies.html', '/cookies'], file: 'public/pages/cookies.html' },
  { paths: ['/about.html', '/about'], file: 'public/pages/about.html' },
  { paths: ['/contact.html', '/contact'], file: 'public/pages/contact.html' },
  { paths: ['/api-docs.html', '/api-docs'], file: 'public/pages/api-docs.html' },
  { paths: ['/data-protection.html'], file: 'public/pages/data-protection.html' },
  { paths: ['/help.html', '/help'], file: 'public/pages/help.html' },
  { paths: ['/faq.html', '/faq'], file: 'public/pages/faq.html' },
  { paths: ['/trust-safety.html'], file: 'public/pages/trust-safety.html' },
  { paths: ['/status.html', '/status'], file: 'public/pages/status.html' },
];

function registerLaunchPageRoutes(app, rootDir) {
  for (const entry of LAUNCH_PAGES) {
    const abs = path.join(rootDir, entry.file);
    for (const routePath of entry.paths) {
      app.get(routePath, (req, res) => {
        if (!fs.existsSync(abs)) {
          return res.status(404).send(`Page not found. Run: node scripts/generate-launch-pages.js`);
        }
        res.sendFile(abs);
      });
    }
  }

  app.get('/beta-readiness-dashboard.html', (req, res) => {
    const dash = path.join(rootDir, 'beta-readiness-dashboard.html');
    if (fs.existsSync(dash)) return res.sendFile(dash);
    res.status(404).send('Dashboard not found');
  });
}

module.exports = { registerLaunchPageRoutes, LAUNCH_PAGES };
