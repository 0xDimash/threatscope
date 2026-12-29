/** Device form: model, version, interfaces, redundant pair, and the known CVEs of that version. */
import './networkMap.css';
import { getLocale, subscribeLocale, t } from '../i18n';
import { checkAssetCves, fetchAssetCves, markCve, updateAsset, type AssetCves, type CveItem } from '../data/api';
import type { Asset, Interface } from '../types/contract';
import { describeFailure } from './apiMessages';
import { button, el, openDialog } from './dom';
import { roomT, type RoomMessageKey } from './roomUiMessages';

const FIRST_CVES = 8;

const FIELDS: ReadonlyArray<{
  key: 'vendor' | 'model' | 'firmware' | 'cpe' | 'redundancy_group';
  labelKey: RoomMessageKey;
  hintKey?: RoomMessageKey;
}> = [
  { key: 'vendor', labelKey: 'device.vendor' },
  { key: 'model', labelKey: 'device.model' },
  { key: 'firmware', labelKey: 'device.firmware' },
  { key: 'cpe', labelKey: 'device.cpe', hintKey: 'device.cpeHint' },
  { key: 'redundancy_group', labelKey: 'device.redundancy', hintKey: 'device.redundancyHint' },
];

const INTERFACE_KEYS: Record<string, RoomMessageKey> = {
  port: 'device.portName',
  ip: 'device.ipAddress',
  subnet: 'device.subnet',
  vlan: 'device.vlan',
};

type StatusSpec =
  | { kind: 'room'; key: RoomMessageKey; params?: Record<string, string | number>; failed?: boolean }
  | { kind: 'raw'; text: string; failed?: boolean };

/** `onChanged` runs after every stored change, so the screens behind can refresh. */
export function openDeviceDetails(root: HTMLElement, initial: Asset, onChanged: () => void | Promise<void>): void {
  let asset = initial;
  let stopLocale = (): void => {};
  const dialog = openDialog(root, 'modal wide device-modal', roomT('device.dialogAria', { name: asset.name }), () => stopLocale());

  // ----- details -----
  const inputs = new Map<string, HTMLInputElement>();
  const fieldRefs: Array<{
    labelEl: HTMLElement;
    hintEl: HTMLElement | null;
    labelKey: RoomMessageKey;
    hintKey?: RoomMessageKey;
  }> = [];
  const form = el('form', 'device-form');
  for (const field of FIELDS) {
    const input = el('input', 'field-input');
    input.value = asset[field.key] ?? '';
    input.autocomplete = 'off';
    inputs.set(field.key, input);
    const labelEl = el('span', 'field-label');
    const hintEl = field.hintKey ? el('small') : null;
    fieldRefs.push({ labelEl, hintEl, labelKey: field.labelKey, hintKey: field.hintKey });
    form.append(el('label', 'device-field', labelEl, input, ...(hintEl ? [hintEl] : [])));
  }

  const rows = el('div', 'device-interfaces');
  const addRow = (item: Interface): void => {
    const cell = (field: string, value: string, placeholder: string): HTMLInputElement => {
      const input = el('input', 'field-input');
      input.value = value;
      input.placeholder = placeholder;
      input.dataset.interfaceField = field;
      const key = INTERFACE_KEYS[field];
      if (key) input.setAttribute('aria-label', roomT(key));
      return input;
    };
    const vlan = cell('vlan', item.vlan === null ? '' : String(item.vlan), roomT('device.vlanPlaceholder'));
    vlan.inputMode = 'numeric';
    const row = el(
      'div', 'device-interface',
      cell('port', item.name, 'eth0'), cell('ip', item.ip ?? '', '10.0.0.1'),
      cell('subnet', item.subnet ?? '', '10.0.0.0/24'), vlan,
    );
    const remove = button('modal-close', '×', () => row.remove());
    remove.dataset.interfaceRemove = 'true';
    remove.setAttribute('aria-label', roomT('device.removeInterface'));
    row.append(remove);
    rows.append(row);
  };
  (asset.interfaces ?? []).forEach(addRow);

  const paintInterfaceLabels = (): void => {
    for (const row of rows.querySelectorAll<HTMLElement>('.device-interface')) {
      for (const input of row.querySelectorAll<HTMLInputElement>('input[data-interface-field]')) {
        const field = input.dataset.interfaceField ?? '';
        const key = INTERFACE_KEYS[field];
        if (key) input.setAttribute('aria-label', roomT(key));
        if (field === 'vlan') input.placeholder = roomT('device.vlanPlaceholder');
      }
      row.querySelector<HTMLButtonElement>('[data-interface-remove]')?.setAttribute('aria-label', roomT('device.removeInterface'));
    }
  };

  const status = el('p', 'export-status');
  status.setAttribute('role', 'status');
  const save = el('button', 'btn-solid');
  save.type = 'submit';
  const interfacesLabel = el('span', 'field-label');
  const interfacesHint = el('small');
  const addInterface = button('export-btn', '', () => addRow({ name: '', ip: null, subnet: null, vlan: null }));
  form.append(
    el('div', 'device-field is-wide', interfacesLabel, rows, addInterface, interfacesHint),
    el('div', 'modal-actions is-wide', status, save),
  );

  let statusSpec: StatusSpec | null = null;
  const paintStatus = (): void => {
    if (!statusSpec) {
      status.textContent = '';
      status.classList.remove('error');
      return;
    }
    status.textContent = statusSpec.kind === 'raw'
      ? statusSpec.text
      : roomT(statusSpec.key, statusSpec.params);
    status.classList.toggle('error', Boolean(statusSpec.failed));
  };
  const sayRoom = (key: RoomMessageKey, params?: Record<string, string | number>, failed = false): void => {
    statusSpec = { kind: 'room', key, params, failed };
    paintStatus();
  };
  const sayRaw = (text: string, failed = false): void => {
    statusSpec = { kind: 'raw', text, failed };
    paintStatus();
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const interfaces: Interface[] = [];
    for (const row of rows.children) {
      const [name, ip, subnet, vlan] = [...row.querySelectorAll('input')].map((input) => input.value.trim());
      if (!name && !ip && !subnet && !vlan) continue;
      if (!name) return sayRoom('device.portNameRequired', undefined, true);
      if (vlan && !/^\d+$/.test(vlan)) return sayRoom('device.vlanNumber', { vlan }, true);
      interfaces.push({ name, ip: ip || null, subnet: subnet || null, vlan: vlan ? Number(vlan) : null });
    }
    const text = (key: string): string | null => inputs.get(key)!.value.trim() || null;
    save.disabled = true;
    sayRoom('device.saving');
    updateAsset(asset.id, {
      vendor: text('vendor'), model: text('model'), firmware: text('firmware'), cpe: text('cpe'),
      redundancy_group: text('redundancy_group'), interfaces,
    })
      .then(async (saved) => {
        const dropped = Boolean(text('cpe')) && !saved.cpe;
        asset = saved;
        inputs.get('cpe')!.value = saved.cpe ?? ''; // the server moves it along with the version
        sayRoom(dropped ? 'device.savedCpeDropped' : 'device.saved');
        await onChanged();
        await loadCves();
      })
      .catch((error) => sayRaw(describeFailure(error, 'save the device'), true))
      .finally(() => (save.disabled = false));
    return undefined;
  });

  // ----- CVEs -----
  const cveHost = el('div', 'device-cves');
  let showAll = false;
  let lastCves: AssetCves | null = null;
  let cvesError: string | null = null;
  let checking = false;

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
      el('div', 'device-cve-head', link, el('span', '', item.score === null ? roomT('device.noScore') : `${item.score.toFixed(1)} ${item.severity ?? ''}`.trim()),
        el('label', '', box, ` ${roomT('device.patched')}`)),
      ...(item.summary ? [el('p', '', item.summary)] : []),
    );
  }

  const note = el('p', 'export-status error');
  note.setAttribute('role', 'status');

  function paintCves(cves: AssetCves): void {
    lastCves = cves;
    cvesError = null;
    note.textContent = '';
    const checked = cves.checked_at ? new Date(cves.checked_at).toLocaleDateString(getLocale()) : '';
    const summary =
      cves.status === 'no_product' ? roomT('device.noProduct')
      : cves.status === 'not_checked' ? roomT('device.notChecked')
      : cves.match === 'exact' ? roomT('device.exactSummary', { total: cves.total, open: cves.open, checked })
      : roomT('device.mentionSummary', { total: cves.total, checked });
    const check = button('export-btn', roomT(checking ? 'device.checking' : 'device.checkNvd'), () => {
      checking = true;
      check.disabled = true;
      check.textContent = roomT('device.checking');
      checkAssetCves(asset.id)
        .then(async (fresh) => {
          checking = false;
          paintCves(fresh);
          await onChanged();
        })
        .catch((error) => {
          checking = false;
          paintCves(cves);
          note.textContent = describeFailure(error, 'check for CVEs');
        });
    });
    check.disabled = checking || cves.status === 'no_product';
    const items = showAll ? cves.items : cves.items.slice(0, FIRST_CVES);
    const parts: HTMLElement[] = [el('p', 'modal-note', summary), check, note, el('ul', 'device-cve-list', ...items.map(cveRow))];
    if (cves.items.length > items.length) {
      parts.push(button('export-btn', roomT('device.showMostSevere', { count: cves.items.length }), () => {
        showAll = true;
        paintCves(cves);
      }));
    } else if (showAll && cves.total > cves.items.length) {
      parts.push(el('p', 'modal-note', roomT('device.othersLessSevere', { count: cves.total - cves.items.length })));
    }
    cveHost.replaceChildren(...parts);
  }

  function paintCvesLoadError(): void {
    if (cvesError === null) return;
    cveHost.replaceChildren(el('p', 'export-status error', cvesError));
  }

  async function loadCves(): Promise<void> {
    try {
      paintCves(await fetchAssetCves(asset.id));
    } catch (error) {
      lastCves = null;
      cvesError = describeFailure(error, 'load the CVEs');
      paintCvesLoadError();
    }
  }

  const close = button('modal-close', '×', () => dialog.close());
  const knownVulns = el('h3');
  const cveNote = el('p', 'modal-note');
  dialog.append(
    el('div', 'modal-head', el('h2', '', asset.name), close),
    form,
    el('section', 'modal-section', knownVulns, cveNote, cveHost),
  );

  function paintLocale(): void {
    dialog.setAttribute('aria-label', roomT('device.dialogAria', { name: asset.name }));
    for (const ref of fieldRefs) {
      ref.labelEl.textContent = roomT(ref.labelKey);
      if (ref.hintEl && ref.hintKey) ref.hintEl.textContent = roomT(ref.hintKey);
    }
    save.textContent = t('button.save');
    interfacesLabel.textContent = roomT('device.interfaces');
    interfacesHint.textContent = roomT('device.interfacesHint');
    addInterface.textContent = roomT('device.addInterface');
    paintInterfaceLabels();
    paintStatus();
    close.setAttribute('aria-label', t('button.close'));
    knownVulns.textContent = roomT('device.knownVulns');
    cveNote.textContent = roomT('device.cveNote');
    if (lastCves) paintCves(lastCves);
    else paintCvesLoadError();
  }

  stopLocale = subscribeLocale(paintLocale);
  paintLocale();
  void loadCves();
}
