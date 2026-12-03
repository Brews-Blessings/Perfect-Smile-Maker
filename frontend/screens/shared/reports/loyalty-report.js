/* Reports › Loyalty */
REPORT_MODULES.loyalty = {
  title: () => 'Loyalty', defaultDrill: 'eligible',
  subtitle: () => db.settings.loyalty.enabled ? `Reward after ${db.settings.loyalty.visitsRequired} completed visits.` : 'The loyalty program is turned off.',
  build(c) {
    const { sel, drill } = c, r = c.r, LC = db.settings.loyalty;
    const allLo = db.patients.map(loyaltyOf), allRewards = allLo.flatMap(l => l.rewards);
    const eligible = allRewards.filter(x => x.status === 'Available'), earnedP = allRewards.filter(x => inPeriod(x.earned, r)), redeemedP = allRewards.filter(x => x.redemption && inPeriod(x.redemption.date, r));
    const discounts = redeemedP.filter(x => x.redemption.type === 'Discount').length, freebies = redeemedP.length - discounts;
    const d = drill;
    let drillTitle, drillBody;
    { const m = { eligible: [eligible, 'Patients eligible for a reward right now'], earned: [earnedP, 'Rewards earned in this period'], redeemed: [redeemedP, 'Rewards redeemed in this period (discounts and freebies given)'] }[d] || [eligible, 'Patients eligible for a reward right now']; drillTitle = m[1]; drillBody = rewardTable(m[0], false); }
    const body = `<div class="cards cards-5">
      ${rstat('Eligible for rewards', eligible.length, 'Have an unredeemed reward now', `setDrill('eligible')`, { yellow: true, selected: sel('eligible') })}
      ${rstat('Rewards earned', earnedP.length, 'Earned in this period', `setDrill('earned')`, { selected: sel('earned') })}
      ${rstat('Rewards redeemed', redeemedP.length, 'Redeemed in this period', `setDrill('redeemed')`, { selected: sel('redeemed') })}
      ${rstat('Discounts / freebies given', discounts + ' / ' + freebies, 'From redeemed rewards', `setDrill('redeemed')`)}
    </div>`;
    const rewardRows = allRewards.slice().sort((a, b) => b.earned.localeCompare(a.earned)).map(x => [x.id, x.patientId, pname(x.patientId), x.earned, x.expires || 'No expiry', x.status, x.redemption ? x.redemption.date : '', x.redemption ? x.redemption.by : '', x.redemption ? x.redemption.type + ': ' + x.redemption.value : '']);
    const sheets = [
      { name: 'Rewards', rows: [['Reward ID', 'Patient ID', 'Patient', 'Earned', 'Expires', 'Status', 'Redeemed on', 'Redeemed by', 'Reward given'], ...rewardRows] },
    ];
    return {
      body, drillTitle, drillBody,
      calc: `<li><b>Loyalty</b> — each Completed visit adds 1 to the patient’s count; at the qualifying number (Settings › Loyalty Settings) a reward is earned and the count restarts. Cancelled and No-show appointments neither count as visits nor reset active progress; only reward redemption resets progress.</li>
        <li><b>Eligible</b> = has an unredeemed, unexpired reward right now (not limited to the period).</li>
        <li><b>Rewards earned / redeemed</b> = rewards earned, or marked redeemed, within the period. <b>Discounts / freebies given</b> = redeemed rewards split by reward type.</li>
`,
      summary: [['LOYALTY'], ['Program', LC.enabled ? `On — reward after ${LC.visitsRequired} completed visits` : 'Off'], ['Eligible for rewards', eligible.length], ['Rewards earned', earnedP.length], ['Rewards redeemed', redeemedP.length], ['Discounts given', discounts], ['Freebies given', freebies]],
      sheets
    };
  }
};
