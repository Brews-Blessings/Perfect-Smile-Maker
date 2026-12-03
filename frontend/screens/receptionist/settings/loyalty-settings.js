/* Receptionist › Settings › Loyalty Settings — view the rules only. */
SCREENS.receptionist.settings.loyalty = {
  title: 'Loyalty Settings',
  subtitle: 'View the loyalty program rules.',
  render: () => `<div class="panel">${loyaltyViewPanel()}</div>`
};

function loyaltyViewPanel() {
  const L = db.settings.loyalty;
  return `<h3>Loyalty settings</h3><p>Program: <b>${L.enabled ? 'On' : 'Off'}</b></p><p>Reward after <b>${L.visitsRequired}</b> completed visits: <b>${esc(L.rewardType)} — ${esc(L.rewardValue)}</b></p><p>Expiration: <b>${L.expiryDays ? L.expiryDays + ' days after earning' : 'No expiry'}</b> · Limit: <b>${L.maxRewards ? L.maxRewards + ' per patient' : 'Unlimited'}</b></p><p>Cancelled and No-show appointments do not count or reset progress. Only reward redemption resets active progress.</p><p>Conditions: ${esc(L.conditions)}</p>`;
}
