/* Owner › Settings › Loyalty Settings — edit the reward rules and manage reward records. */
SCREENS.owner.settings.loyalty = {
  title: 'Loyalty Settings',
  subtitle: 'Reward rules and reward records.',
  render: () => `<div class="panel">${loyaltyPanel()}</div>`
};

function loyaltyPanel() {
  const L = db.settings.loyalty, all = db.patients.map(loyaltyOf).flatMap(l => l.rewards).sort((a, b) => b.earned.localeCompare(a.earned));
  const form = `<div class="form-grid">
    <div class="field wide"><label class="check"><input type="checkbox" id="lyOn" ${L.enabled ? 'checked' : ''}> Loyalty program enabled</label></div>
    <div class="field"><label>Qualifying completed visits</label><input type="number" id="lyVisits" min="10" step="1" value="${L.visitsRequired}"></div>
    <div class="field"><label>Reward type</label><select id="lyType"><option ${L.rewardType === 'Discount' ? 'selected' : ''}>Discount</option><option ${L.rewardType === 'Freebie' ? 'selected' : ''}>Freebie</option></select></div>
    <div class="field wide"><label>Reward (discount or freebie)</label><input id="lyValue" value="${esc(L.rewardValue)}"></div>
    <div class="field"><label>Reward expires after (days, 0 = never)</label><input type="number" id="lyExpiry" min="0" value="${L.expiryDays}"></div>
    <div class="field"><label>Max rewards per patient (0 = unlimited)</label><input type="number" id="lyMax" min="0" value="${L.maxRewards}"></div>
    <p class="muted-small">Only Completed appointments count. Cancelled and No-show appointments do not count or reset progress. Only reward redemption resets active progress.</p></div>
    <div class="field wide"><label>Reward conditions</label><textarea id="lyCond">${esc(L.conditions)}</textarea></div></div><button class="btn" onclick="saveLoyalty()">Save loyalty settings</button>`;
  return `<h3>Loyalty settings</h3>${form}<div class="section-title"><h3>Reward records</h3><span class="muted-small">${all.length} earned · view and manage redemptions</span></div>${rewardTable(all, true)}`;
}
const loyaltyText = L => `${L.enabled ? 'On' : 'Off'} · ${L.visitsRequired} visits · ${L.rewardType}: ${L.rewardValue} · expires ${L.expiryDays || 'never'} · max ${L.maxRewards || 'unlimited'}`;
async function saveLoyalty() {
  if (!confirm('Save the loyalty settings changes?')) return;
  if (!isOwner()) return;

  const g = id => document.getElementById(id);
  const current = db.settings.loyalty;

  const visitsRequired = Number(g('lyVisits').value);
  const expiryDays = Number(g('lyExpiry').value);
  const maxRewards = Number(g('lyMax').value);
  const rewardValue = g('lyValue').value.trim();
  const conditions = g('lyCond').value;

  if (!Number.isInteger(visitsRequired) || visitsRequired < 10) {
  alert('Visits required must be a whole number of at least 10.');
  return;
}

  if (!Number.isInteger(expiryDays) || expiryDays < 0 ||
      !Number.isInteger(maxRewards) || maxRewards < 0) {
    alert('Expiry days and maximum rewards cannot be negative.');
    return;
  }

  if (!rewardValue) {
    alert('Please enter the reward value.');
    return;
  }

  if (conditions.length > 100) {
    alert('Loyalty conditions must not exceed 100 characters.');
    return;
  }

  const updatedSettings = {
    ...db.settings,
    loyalty: {
      ...current,
      enabled: g('lyOn').checked,
      visitsRequired,
      rewardType: g('lyType').value,
      rewardValue,
      expiryDays,
      maxRewards,
      conditions
    }
  };

  try {
    await updateSettingsOnServer(updatedSettings);
    renderPage();
    toast('Loyalty settings saved.', 'ok');
  } catch (err) {
    alert('Unable to save loyalty settings. ' + err.message);
  }
}
