/** Device form: model, version, interfaces, redundant pair, and the known CVEs of that version. */
import './networkMap.css';
import { checkAssetCves, fetchAssetCves, markCve, updateAsset, type AssetCves, type CveItem } from '../data/api';
import type { Asset, Interface } from '../types/contract';
import { describeFailure } from './apiMessages';
import { button, el, openDialog } from './dom';

const FIRST_CVES = 8;

const FIELDS = [
  { key: 'vendor', label: 'Vendor', hint: '' },
  { key: 'model', label: 'Model', hint: '' },
  { key: 'firmware', label: 'Firmware or software version', hint: '' },
  { key: 'cpe', label: 'NVD product id (CPE)', hint: 'Optional. With it, CVEs are matched to the exact version.' },
  { key: 'redundancy_group', label: 'Redundant pair name', hint: 'Devices with the same name count as one router.' },
] as const;

/** `onChanged` runs after every stored change, so the screens behind can refresh. */
export function openDeviceDetails(root: HTMLElement, initial: Asset, onChanged: () => void | Promise<void>): void {
  let asset = initial;
  const dialog = openDialog(root, 'modal wide device-modal', `Device details: ${asset.name}`);

  // ----- details -----
  const inputs = new Map<string, HTMLInputElement>();
  const form = el('form', 'device-form');
  for (const field of FIELDS) {
    const input = el('input', 'field-input');
    input.value = asset[field.key] ?? '';
    input.autocomplete = 'off';
    inputs.set(field.key, input);
    form.append(el('label', 'device-field', el('span', 'field-label', field.label), input, ...(field.hint ? [el('small', '', field.hint)] : [])));
  }

  const rows = el('div', 'device-interfaces');
  const addRow = (item: Interface): void => {
    const cell = (label: string, value: string, placeholder: string): HTMLInputElement => {
      const input = el('input', 'field-input');
      input.value = value;
      input.placeholder = placeholder;
      input.setAttribute('aria-label', label);
      return input;
    };
    const vlan = cell('VLAN', item.vlan === null ? '' : String(item.vlan), 'VLAN');
    vlan.inputMode = 'numeric';
    const row = el(
      'div', 'device-interface',
      cell('Port name', item.name, 'eth0'), cell('IP address', item.ip ?? '', '10.0.0.1'),
      cell('Subnet', item.subnet ?? '', '10.0.0.0/24'), vlan,
    );
    const remove = button('modal-close', '×', () => row.remove());
    remove.setAttribute('aria-label', 'Remove this interface');
    row.append(remove);
    rows.append(row);
  };
  (asset.interfaces ?? []).forEach(addRow);

  const status = el('p', 'export-status');
  status.setAttribute('role', 'status');
  const save = el('button', 'btn-solid', 'Save');
  save.type = 'submit';
  form.append(
    el('div', 'device-field is-wide', el('span', 'field-label', 'Interfaces'), rows,
      button('export-btn', 'Add interface', () => addRow({ name: '', ip: null, subnet: null, vlan: null })),
      el('small', '', 'One port with two VLANs is two rows with the same port name.')),
    el('div', 'modal-actions is-wide', status, save),
  );

  const say = (text: string, failed = false): void => {
    status.textContent = text;
    status.classList.toggle('error', failed);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const interfaces: Interface[] = [];
    for (const row of rows.children) {
      const [name, ip, subnet, vlan] = [...row.querySelectorAll('input')].map((input) => input.value.trim());
      if (!name && !ip && !subnet && !vlan) continue;
      if (!name) return say('Give every interface a port name.', true);
      if (vlan && !/^\d+$/.test(vlan)) return say(`VLAN must be a number: ${vlan}`, true);
      interfaces.push({ name, ip: ip || null, subnet: subnet || null, vlan: vlan ? Number(vlan) : null });
    }
    const text = (key: string): string | null => inputs.get(key)!.value.trim() || null;
    save.disabled = true;
    say('Saving…');
    updateAsset(asset.id, {
      vendor: text('vendor'), model: text('model'), firmware: text('firmware'), cpe: text('cpe'),
      redundancy_group: text('redundancy_group'), interfaces,
    })
      .then(async (saved) => {
        const dropped = Boolean(text('cpe')) && !saved.cpe;
        asset = saved;
        inputs.get('cpe')!.value = saved.cpe ?? ''; // the server moves it along with the version
        say(dropped ? 'Saved. The product id was removed because it named the old product.' : 'Saved.');
        await onChanged();
        await loadCves();
      })
      .catch((error) => say(describeFailure(error, 'save the device'), true))
      .finally(() => (save.disabled = false));
    return undefined;
  });

  // ----- CVEs -----
  const cveHost = el('div', 'device-cves');
  let showAll = false;

  function cveRow(item: CveItem): HTMLElement {
    const box = el('input');
    box.type = 'checkbox';
    box.checked = item.patched;
    box.addEventListener('change', () => {
      box.disabled = true;
      markCve(asset.id, item.id, box.checked)
        .then(async (cves) => {
          paintCves(cves);
          await onChanged();
        })
        .catch((error) => {
          box.checked = !box.checked;
          box.disabled = false;
          note.textContent = describeFailure(error, 'save the patch mark');
        });
    });
    const link = el('a', '', item.id);
    link.href = `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(item.id)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return el(
      'li', item.patched ? 'device-cve is-patched' : 'device-cve',
      el('div', 'device-cve-head', link, el('span', '', item.score === null ? 'no score' : `${item.score.toFixed(1)} ${item.severity ?? ''}`),
        el('label', '', box, ' Patched')),
      ...(item.summary ? [el('p', '', item.summary)] : []),
    );
  }

  const note = el('p', 'export-status error');
  note.setAttribute('role', 'status');

  function paintCves(cves: AssetCves): void {
    note.textContent = '';
    const checked = cves.checked_at ? new Date(cves.checked_at).toLocaleDateString() : '';
    const summary =
      cves.status === 'no_product' ? 'Add a vendor and model, save, and then check for CVEs.'
      : cves.status === 'not_checked' ? 'This version has not been checked yet.'
      : cves.match === 'exact' ? `${cves.total} known for this exact version, ${cves.open} not patched. Checked ${checked}.`
      : `${cves.total} mention this model. The version is not confirmed, so some may not apply. Checked ${checked}.`;
    const check = button('export-btn', 'Check NVD now', () => {
      check.disabled = true;
      check.textContent = 'Checking, up to a minute…';
      checkAssetCves(asset.id)
        .then(async (fresh) => {
          paintCves(fresh);
          await onChanged();
        })
        .catch((error) => {
          paintCves(cves);
          note.textContent = describeFailure(error, 'check for CVEs');
        });
    });
    check.disabled = cves.status === 'no_product';
    const items = showAll ? cves.items : cves.items.slice(0, FIRST_CVES);
    const parts: HTMLElement[] = [el('p', 'modal-note', summary), check, note, el('ul', 'device-cve-list', ...items.map(cveRow))];
    if (cves.items.length > items.length) {
      parts.push(button('export-btn', `Show ${cves.items.length} most severe`, () => {
        showAll = true;
        paintCves(cves);
      }));
    } else if (showAll && cves.total > cves.items.length) {
      parts.push(el('p', 'modal-note', `The other ${cves.total - cves.items.length} are less severe. They still count when an event uses one.`));
    }
    cveHost.replaceChildren(...parts);
  }

  async function loadCves(): Promise<void> {
    try {
      paintCves(await fetchAssetCves(asset.id));
    } catch (error) {
      cveHost.replaceChildren(el('p', 'export-status error', describeFailure(error, 'load the CVEs')));
    }
  }

  const close = button('modal-close', '×', () => dialog.close());
  close.setAttribute('aria-label', 'Close');
  dialog.append(
    el('div', 'modal-head', el('h2', '', asset.name), close),
    form,
    el(
      'section', 'modal-section',
      el('h3', '', 'Known vulnerabilities'),
      el('p', 'modal-note', 'CVE records come from NVD. The device inventory is demo data.'),
      cveHost,
    ),
  );
  void loadCves();
}
