// This repo is linked to a Vercel project ("btcc") that used to deploy on
// every push. The scraper bots commit ~90 times a day, which used up the
// Hobby plan's 100 deployments a day across the whole account, so the
// website (btcchub.vercel.app, a separate repo) couldn't deploy. Keep
// auto-deploys off here; see README §23 "Vercel".
const fs = require('fs');
const path = require('path');

describe('vercel.json', () => {
  it('turns off Git-triggered deployments for this repo', () => {
    const config = JSON.parse(fs.readFileSync(path.join(__dirname, '../../vercel.json'), 'utf8'));
    expect(config.git.deploymentEnabled).toBe(false);
  });
});
