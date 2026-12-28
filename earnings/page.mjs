import { mountEarningsSnapshot, validSnapshot } from './shared/earnings-view.mjs';

const target = document.getElementById('snapshot');
const selector = document.getElementById('period');
try {
  const res = await fetch('./snapshots.json');
  if (!res.ok) throw new Error('snapshot unavailable');
  const snapshots = await res.json();
  if (!Array.isArray(snapshots) || !snapshots.every(validSnapshot)) throw new Error('invalid snapshot');
  if (!snapshots.length) target.textContent = '暂无已发布的财报快照';
  else {
    for (const snapshot of snapshots) selector.add(new Option(snapshot.period, snapshot.period));
    selector.closest('label').hidden = false;
    const render = () => mountEarningsSnapshot(target, snapshots.find((item) => item.period === selector.value));
    selector.addEventListener('change', render);
    render();
  }
} catch {
  target.textContent = '财报快照未取到';
}
