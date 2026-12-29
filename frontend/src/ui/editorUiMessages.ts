/**
 * Isolated EN/RU/KK copy for the Space editor, known space-save notices/errors and the
 * offline connection banner. Kept out of the shared dictionaries so this wave owns its strings.
 *
 * Plain text only: callers render with textContent / setAttribute. Raw space titles, component
 * ids, asset ids/names, coordinates and unknown kinds stay data and are only passed as placeholders.
 */
import {
  formatNumber,
  getLocale,
  type Locale,
  type Message,
  type MessageParams,
  type PluralCategory,
} from '../i18n';
import type { PluralMessage } from '../i18n/types';

export const editorEn = {
  // ----- component kinds (known fixed values) -----
  'kind.rack': 'Server Rack',
  'kind.switch': 'Switch',
  'kind.pc': 'Workstation',
  'kind.monitor': 'Monitor',
  'kind.nas': 'NAS',
  'kind.cam': 'Camera',
  'kind.iot': 'IoT Hub',
  'kindShort.rack': 'Rack',
  'kindShort.switch': 'Switch',
  'kindShort.pc': 'PC',
  'kindShort.monitor': 'Monitor',
  'kindShort.nas': 'NAS',
  'kindShort.cam': 'Cam',
  'kindShort.iot': 'IoT',

  // ----- dialog chrome and static help -----
  'dialog.newTitle': 'New space',
  'dialog.editTitle': 'Edit space',
  'dialog.closeAria': 'Close',
  'dialog.newNote': 'Pick a component type, choose an empty grid slot, then bind it to an asset.',
  'dialog.editNote':
    'Rename the room, bind devices, or explicitly move them. Untouched devices keep their exact saved positions.',
  'field.name': 'Name',
  'field.namePlaceholder': 'e.g. HQ · floor 3',
  'field.assetBinding': 'Asset binding',
  'palette.toolsAria': 'Component tools',
  'palette.addLabel': 'Add component',
  'palette.hint': 'Pick a type, then choose an empty grid slot.',
  'records.label': 'Devices',
  'records.clear': 'Clear all devices',
  'stage.aria': 'Room grid and selected device',
  'grid.aria': 'Room grid, {cols} columns by {rows} rows',
  'grid.guideMove':
    'Move mode: choose an empty slot as the new position. Occupied slots are refused; Cancel move or Escape keeps the original position unchanged.',
  'grid.guideIdle':
    'Click an empty slot to add the selected component type, or a filled slot to select its device. Arrow keys move between slots; Home/End go to row ends, Ctrl+Home/End to grid ends.',
  'selection.empty': 'No device selected. Choose one on the grid or in the devices list.',
  'selection.id': 'ID {id}',
  'selection.coordsOnGrid': 'x {x}, z {z} · row {row}, column {col}',
  'selection.coordsOffGrid': 'x {x}, z {z} · off-grid',
  'selection.exactSuffix': ' · exact saved position',
  'selection.binding': 'Binding: {binding}',
  'selection.note.offGrid':
    'Off-grid: kept at its exact saved position and never dropped. Use Move selected to place it on the grid.',
  'selection.note.exact':
    'Exact position kept (not a grid centre). Viewing or binding does not snap it; moving snaps to the chosen slot centre.',
  'selection.note.shared': {
    one: 'Shares this slot with {count} other device; all {total} records are kept separately in the devices list.',
    other:
      'Shares this slot with {count} other devices; all {total} records are kept separately in the devices list.',
  },
  'selection.note.stale': 'Saved binding {id} is not in the current inventory and stays visible.',
  'selection.note.moving':
    'Move mode: choose an empty slot in the grid. Occupied slots are refused; Cancel move keeps the original position.',

  // ----- bindings and inventory status -----
  'binding.unbound': 'Not bound to an asset',
  'binding.missingLoading': '{id} (loading inventory…)',
  'binding.missingUnavailable': '{id} (inventory unavailable)',
  'binding.missingNotInInventory': '{id} (not in inventory)',
  'binding.assetWithId': '{name} · {id}',
  'inventory.loading': 'Loading inventory…',
  'inventory.error':
    'Inventory unavailable. Saved bindings stay visible and unchanged; you can still edit or save.',
  'inventory.empty': 'Inventory is empty. Devices can stay unbound; saved bindings remain visible.',
  'inventory.ready': {
    one: '{count} inventory asset available. Saved bindings not in inventory stay visible.',
    other: '{count} inventory assets available. Saved bindings not in inventory stay visible.',
  },

  // ----- editor actions and outcomes -----
  'actions.undo': 'Undo',
  'actions.move': 'Move selected',
  'actions.cancelMove': 'Cancel move',
  'actions.remove': 'Remove selected',
  'actions.cancel': 'Cancel',
  'actions.saveNew': 'Create space',
  'actions.saveEdit': 'Save changes',
  'actions.savingNew': 'Creating space…',
  'actions.savingEdit': 'Saving changes…',
  'status.added': 'Added {kind} at row {row}, column {col}.',
  'status.moved': 'Moved {kind} to row {row}, column {col}. Its ID and binding are unchanged.',
  'status.moveCancelled': 'Move cancelled. The device stays at its original position.',
  'status.moveMode': 'Move mode: choose an empty grid slot. Cancel move or Escape keeps the original position.',
  'status.assetBound': 'Asset binding updated.',
  'status.assetCleared': 'Asset binding cleared.',
  'status.restored': 'Restored: {what}.',
  'status.removed': 'Removed {kind}. Use Undo to restore it at its exact position.',
  'status.cleared': {
    one: 'Cleared {count} device. Use Undo to restore the layout.',
    other: 'Cleared {count} devices. Use Undo to restore the layout.',
  },
  'undo.removed': 'Removed {kind} ({id}).',
  'undo.cleared': {
    one: 'Cleared {count} device.',
    other: 'Cleared {count} devices.',
  },
  'undo.aria': 'Undo: {message}',
  'error.addFallback': 'Could not add the device.',
  'error.moveFallback': 'Choose an empty slot.',
  'error.saveNew': 'Could not create the space.',
  'error.saveEdit': 'Could not save the space.',
  'error.model.chooseSlot': 'Choose a grid slot.',
  'error.model.limit': 'A space can hold at most {max} devices. Remove one before adding another.',
  'error.model.uniqueId': 'Could not create a unique component id. Try again.',
  'error.model.occupied': 'That slot already holds a device.',
  'error.model.chooseMove': 'Choose Move selected first.',
  'error.model.missingSelected': 'The selected device is no longer here.',
  'error.model.targetOccupied':
    'Row {row}, column {col} is occupied by {kind} ({id}). Choose an empty slot or cancel the move.',

  // ----- grid slots, records and counts -----
  'address.rowCol': 'row {row}, column {col}',
  'address.offGrid': 'off-grid',
  'cell.base': 'Row {row}, column {col}',
  'cell.emptySlot': 'empty slot',
  'cell.addAction': 'add {kind}',
  'cell.moveHereAction': 'move selected device here',
  'cell.item': '{kind} ({id})',
  'cell.more': ', and {count} more',
  'cell.occupancy': {
    one: '{count} device',
    other: '{count} devices',
  },
  'cell.selectedSuffix': ', selected',
  'cell.moveOccupiedAction': 'occupied; choose an empty slot',
  'cell.selectAction': 'select device',
  'records.empty': 'No devices yet. Pick a type and click an empty grid slot.',
  'flags.shared': 'shared slot',
  'flags.offGrid': 'off-grid',
  'record.meta': '{id} · x {x}, z {z} · {address} · {binding}',
  'record.aria': '{kind}, {id}, x {x}, z {z}, {address}, {binding}{flags}, select device',
  'summary.base': '{devices} · {bound} bound',
  'summary.shared': {
    one: ' · {count} shared slot',
    other: ' · {count} shared slots',
  },
  'summary.offGrid': ' · {count} off-grid',
  'deviceCount': {
    one: '{count} device',
    other: '{count} devices',
  },

  // ----- spaces.ts known user-facing errors and notices -----
  'space.listFailed':
    'The server could not list spaces (HTTP {status}). Showing the offline copy of the built-in room.',
  'space.pushUnreadable':
    '“{title}” stayed on this device: the server sent a response this app could not read.',
  'space.pushConflict': '“{title}” already exists on the server. Showing the server\'s copy.',
  'space.pushRejected': '“{title}” stayed on this device: {message}',
  'space.pushRetry': '“{title}” is only on this device for now. {message}',
  'space.titleShort': 'Give the space a name (at least 2 characters).',
  'space.titleLong': 'Keep it under {max} characters.',
  'space.tooMany': 'You already have {max} spaces. Delete one first.',
  'space.unreadable': 'The server sent a response this app could not read. Nothing was changed.',
  'space.createdOffline':
    'Backend offline — the space is cached on this device and will sync on the next load.',
  'space.missing': 'That space no longer exists.',
  'space.builtinDelete': 'The built-in room cannot be deleted.',
  'space.alreadyDeleted': 'That space had already been deleted on the server.',
  'space.deleteOffline':
    'Backend offline. The space was not deleted; try again when the connection is back.',
  'space.savedLocal': 'Saved on this device; it will sync when the backend is back.',
  'space.updateOffline':
    'Backend offline. The changes were not saved; try again when the connection is back.',

  // ----- connection.ts offline banner and notices -----
  'conn.bannerOffline':
    'The API is unreachable. Showing the offline mock: live events, risk scores and saved spaces are not available.',
  'conn.retrying': 'Retrying…',
  'conn.reconnected': 'Reconnected. Live data is back.',
} as const satisfies Record<string, Message>;

export type EditorMessageKey = keyof typeof editorEn & string;

const ru: Record<EditorMessageKey, Message> = {
  'kind.rack': 'Серверная стойка',
  'kind.switch': 'Коммутатор',
  'kind.pc': 'Рабочая станция',
  'kind.monitor': 'Монитор',
  'kind.nas': 'NAS',
  'kind.cam': 'Камера',
  'kind.iot': 'IoT-концентратор',
  'kindShort.rack': 'Стойка',
  'kindShort.switch': 'Комм.',
  'kindShort.pc': 'ПК',
  'kindShort.monitor': 'Монитор',
  'kindShort.nas': 'NAS',
  'kindShort.cam': 'Камера',
  'kindShort.iot': 'IoT',

  'dialog.newTitle': 'Новое пространство',
  'dialog.editTitle': 'Редактировать пространство',
  'dialog.closeAria': 'Закрыть',
  'dialog.newNote': 'Выберите тип компонента, затем пустую ячейку сетки и привяжите его к активу.',
  'dialog.editNote':
    'Переименуйте комнату, привяжите устройства или явно переместите их. Нетронутые устройства сохраняют точные сохранённые позиции.',
  'field.name': 'Название',
  'field.namePlaceholder': 'например, HQ · 3 этаж',
  'field.assetBinding': 'Привязка к активу',
  'palette.toolsAria': 'Инструменты компонентов',
  'palette.addLabel': 'Добавить компонент',
  'palette.hint': 'Выберите тип, затем пустую ячейку сетки.',
  'records.label': 'Устройства',
  'records.clear': 'Очистить все устройства',
  'stage.aria': 'Сетка комнаты и выбранное устройство',
  'grid.aria': 'Сетка комнаты: {cols} столбцов × {rows} строк',
  'grid.guideMove':
    'Режим перемещения: выберите пустую ячейку как новую позицию. Занятые ячейки отклоняются; «Отменить перемещение» или Esc сохраняют исходную позицию.',
  'grid.guideIdle':
    'Нажмите пустую ячейку, чтобы добавить выбранный тип компонента, или занятую, чтобы выбрать её устройство. Стрелки перемещают между ячейками; Home/End — к краям строки, Ctrl+Home/End — к краям сетки.',
  'selection.empty': 'Устройство не выбрано. Выберите его на сетке или в списке устройств.',
  'selection.id': 'ID {id}',
  'selection.coordsOnGrid': 'x {x}, z {z} · строка {row}, столбец {col}',
  'selection.coordsOffGrid': 'x {x}, z {z} · вне сетки',
  'selection.exactSuffix': ' · точная сохранённая позиция',
  'selection.binding': 'Привязка: {binding}',
  'selection.note.offGrid':
    'Вне сетки: сохраняется на точной сохранённой позиции и никогда не удаляется. Используйте «Переместить выбранное», чтобы разместить его на сетке.',
  'selection.note.exact':
    'Точная позиция сохранена (не центр ячейки). Просмотр или привязка не выравнивают её по сетке; перемещение выравнивает по центру выбранной ячейки.',
  'selection.note.shared': {
    one: 'В этой ячейке ещё {count} устройство; все записи ({total}) хранятся отдельно в списке устройств.',
    few: 'В этой ячейке ещё {count} устройства; все записи ({total}) хранятся отдельно в списке устройств.',
    many: 'В этой ячейке ещё {count} устройств; все записи ({total}) хранятся отдельно в списке устройств.',
    other: 'В этой ячейке ещё {count} устройства; все записи ({total}) хранятся отдельно в списке устройств.',
  },
  'selection.note.stale':
    'Сохранённая привязка {id} отсутствует в текущем инвентаре и остаётся видимой.',
  'selection.note.moving':
    'Режим перемещения: выберите пустую ячейку на сетке. Занятые ячейки отклоняются; «Отменить перемещение» сохраняет исходную позицию.',

  'binding.unbound': 'Не привязано к активу',
  'binding.missingLoading': '{id} (загрузка инвентаря…)',
  'binding.missingUnavailable': '{id} (инвентарь недоступен)',
  'binding.missingNotInInventory': '{id} (нет в инвентаре)',
  'binding.assetWithId': '{name} · {id}',
  'inventory.loading': 'Загрузка инвентаря…',
  'inventory.error':
    'Инвентарь недоступен. Сохранённые привязки остаются видимыми и неизменными; можно редактировать или сохранять.',
  'inventory.empty':
    'Инвентарь пуст. Устройства могут оставаться без привязки; сохранённые привязки остаются видимыми.',
  'inventory.ready': {
    one: 'Доступно активов инвентаря: {count}. Сохранённые привязки вне инвентаря остаются видимыми.',
    few: 'Доступно активов инвентаря: {count}. Сохранённые привязки вне инвентаря остаются видимыми.',
    many: 'Доступно активов инвентаря: {count}. Сохранённые привязки вне инвентаря остаются видимыми.',
    other: 'Доступно активов инвентаря: {count}. Сохранённые привязки вне инвентаря остаются видимыми.',
  },

  'actions.undo': 'Отменить',
  'actions.move': 'Переместить выбранное',
  'actions.cancelMove': 'Отменить перемещение',
  'actions.remove': 'Удалить выбранное',
  'actions.cancel': 'Отмена',
  'actions.saveNew': 'Создать пространство',
  'actions.saveEdit': 'Сохранить изменения',
  'actions.savingNew': 'Создание пространства…',
  'actions.savingEdit': 'Сохранение изменений…',
  'status.added': 'Добавлено: {kind} — строка {row}, столбец {col}.',
  'status.moved': 'Перемещено: {kind} — строка {row}, столбец {col}. ID и привязка не изменились.',
  'status.moveCancelled': 'Перемещение отменено. Устройство остаётся на исходной позиции.',
  'status.moveMode':
    'Режим перемещения: выберите пустую ячейку сетки. «Отменить перемещение» или Esc сохраняют исходную позицию.',
  'status.assetBound': 'Привязка к активу обновлена.',
  'status.assetCleared': 'Привязка к активу очищена.',
  'status.restored': 'Восстановлено: {what}.',
  'status.removed':
    'Удалено: {kind}. Нажмите «Отменить», чтобы вернуть устройство на точную позицию.',
  'status.cleared': {
    one: 'Очищено: {count} устройство. Нажмите «Отменить», чтобы восстановить компоновку.',
    few: 'Очищено: {count} устройства. Нажмите «Отменить», чтобы восстановить компоновку.',
    many: 'Очищено: {count} устройств. Нажмите «Отменить», чтобы восстановить компоновку.',
    other: 'Очищено: {count} устройства. Нажмите «Отменить», чтобы восстановить компоновку.',
  },
  'undo.removed': 'Удалено: {kind} ({id}).',
  'undo.cleared': {
    one: 'Очищено: {count} устройство.',
    few: 'Очищено: {count} устройства.',
    many: 'Очищено: {count} устройств.',
    other: 'Очищено: {count} устройства.',
  },
  'undo.aria': 'Отменить: {message}',
  'error.addFallback': 'Не удалось добавить устройство.',
  'error.moveFallback': 'Выберите пустую ячейку.',
  'error.saveNew': 'Не удалось создать пространство.',
  'error.saveEdit': 'Не удалось сохранить пространство.',
  'error.model.chooseSlot': 'Выберите ячейку сетки.',
  'error.model.limit':
    'В пространстве может быть не более {max} устройств. Сначала удалите одно.',
  'error.model.uniqueId': 'Не удалось создать уникальный ID компонента. Попробуйте снова.',
  'error.model.occupied': 'Эта ячейка уже занята устройством.',
  'error.model.chooseMove': 'Сначала выберите «Переместить выбранное».',
  'error.model.missingSelected': 'Выбранное устройство больше не здесь.',
  'error.model.targetOccupied':
    'Строка {row}, столбец {col} занята: {kind} ({id}). Выберите пустую ячейку или отмените перемещение.',

  'address.rowCol': 'строка {row}, столбец {col}',
  'address.offGrid': 'вне сетки',
  'cell.base': 'Строка {row}, столбец {col}',
  'cell.emptySlot': 'пустая ячейка',
  'cell.addAction': 'добавить {kind}',
  'cell.moveHereAction': 'переместить выбранное устройство сюда',
  'cell.item': '{kind} ({id})',
  'cell.more': ', и ещё {count}',
  'cell.occupancy': {
    one: '{count} устройство',
    few: '{count} устройства',
    many: '{count} устройств',
    other: '{count} устройства',
  },
  'cell.selectedSuffix': ', выбрано',
  'cell.moveOccupiedAction': 'занято; выберите пустую ячейку',
  'cell.selectAction': 'выбрать устройство',
  'records.empty':
    'Устройств пока нет. Выберите тип и нажмите на пустую ячейку сетки.',
  'flags.shared': 'общая ячейка',
  'flags.offGrid': 'вне сетки',
  'record.meta': '{id} · x {x}, z {z} · {address} · {binding}',
  'record.aria':
    '{kind}, {id}, x {x}, z {z}, {address}, {binding}{flags}, выбрать устройство',
  'summary.base': '{devices} · привязано: {bound}',
  'summary.shared': {
    one: ' · общих ячеек: {count}',
    few: ' · общих ячеек: {count}',
    many: ' · общих ячеек: {count}',
    other: ' · общих ячеек: {count}',
  },
  'summary.offGrid': ' · вне сетки: {count}',
  'deviceCount': {
    one: '{count} устройство',
    few: '{count} устройства',
    many: '{count} устройств',
    other: '{count} устройства',
  },

  'space.listFailed':
    'Сервер не смог получить список пространств (HTTP {status}). Показана офлайн-копия встроенной комнаты.',
  'space.pushUnreadable':
    '«{title}» осталось на этом устройстве: сервер вернул ответ, который приложение не смогло прочитать.',
  'space.pushConflict': '«{title}» уже есть на сервере. Показана копия сервера.',
  'space.pushRejected': '«{title}» осталось на этом устройстве: {message}',
  'space.pushRetry': '«{title}» пока только на этом устройстве. {message}',
  'space.titleShort': 'Дайте пространству название (не менее 2 символов).',
  'space.titleLong': 'Оставьте не более {max} символов.',
  'space.tooMany': 'У вас уже {max} пространств. Сначала удалите одно.',
  'space.unreadable':
    'Сервер вернул ответ, который приложение не смогло прочитать. Ничего не изменено.',
  'space.createdOffline':
    'Бэкенд недоступен — пространство сохранено в кэше на этом устройстве и синхронизируется при следующей загрузке.',
  'space.missing': 'Это пространство больше не существует.',
  'space.builtinDelete': 'Встроенную комнату нельзя удалить.',
  'space.alreadyDeleted': 'Это пространство уже было удалено на сервере.',
  'space.deleteOffline':
    'Бэкенд недоступен. Пространство не удалено; попробуйте снова, когда соединение вернётся.',
  'space.savedLocal':
    'Сохранено на этом устройстве; синхронизируется, когда бэкенд вернётся.',
  'space.updateOffline':
    'Бэкенд недоступен. Изменения не сохранены; попробуйте снова, когда соединение вернётся.',

  'conn.bannerOffline':
    'API недоступен. Показан офлайн-макет: живые события, оценки риска и сохранённые пространства недоступны.',
  'conn.retrying': 'Повторная попытка…',
  'conn.reconnected': 'Соединение восстановлено. Живые данные снова доступны.',
};

const kk: Record<EditorMessageKey, Message> = {
  'kind.rack': 'Серверлік стойка',
  'kind.switch': 'Коммутатор',
  'kind.pc': 'Жұмыс станциясы',
  'kind.monitor': 'Монитор',
  'kind.nas': 'NAS',
  'kind.cam': 'Камера',
  'kind.iot': 'IoT хабы',
  'kindShort.rack': 'Стойка',
  'kindShort.switch': 'Комм.',
  'kindShort.pc': 'ЖС',
  'kindShort.monitor': 'Монитор',
  'kindShort.nas': 'NAS',
  'kindShort.cam': 'Камера',
  'kindShort.iot': 'IoT',

  'dialog.newTitle': 'Жаңа кеңістік',
  'dialog.editTitle': 'Кеңістікті өңдеу',
  'dialog.closeAria': 'Жабу',
  'dialog.newNote':
    'Компонент түрін таңдап, бос тор ұяшығын таңдаңыз, содан кейін оны активке байлаңыз.',
  'dialog.editNote':
    'Бөлмені қайта атаңыз, құрылғыларды байлаңыз немесе оларды анық жылжытыңыз. Тиілмеген құрылғылар сақталған нақты позицияларын сақтайды.',
  'field.name': 'Атауы',
  'field.namePlaceholder': 'мысалы, HQ · 3-қабат',
  'field.assetBinding': 'Активке байлау',
  'palette.toolsAria': 'Компонент құралдары',
  'palette.addLabel': 'Компонент қосу',
  'palette.hint': 'Түрді таңдап, содан кейін бос тор ұяшығын таңдаңыз.',
  'records.label': 'Құрылғылар',
  'records.clear': 'Барлық құрылғыларды тазалау',
  'stage.aria': 'Бөлме торы және таңдалған құрылғы',
  'grid.aria': 'Бөлме торы: {cols} баған × {rows} жол',
  'grid.guideMove':
    'Жылжыту режимі: жаңа позиция ретінде бос ұяшықты таңдаңыз. Бос емес ұяшықтар қабылданбайды; «Жылжытуды болдырмау» немесе Esc бастапқы позицияны сақтайды.',
  'grid.guideIdle':
    'Таңдалған компонент түрін қосу үшін бос ұяшықты, ал оның құрылғысын таңдау үшін толтырылған ұяшықты басыңыз. Көрсеткілер ұяшықтар арасында жылжытады; Home/End — жол шеттеріне, Ctrl+Home/End — тор шеттеріне.',
  'selection.empty': 'Құрылғы таңдалмаған. Оны тордан немесе құрылғылар тізімінен таңдаңыз.',
  'selection.id': 'ID {id}',
  'selection.coordsOnGrid': 'x {x}, z {z} · жол {row}, баған {col}',
  'selection.coordsOffGrid': 'x {x}, z {z} · тордан тыс',
  'selection.exactSuffix': ' · нақты сақталған позиция',
  'selection.binding': 'Байланыс: {binding}',
  'selection.note.offGrid':
    'Тордан тыс: нақты сақталған позициясында сақталады және ешқашан жойылмайды. Оны торға орналастыру үшін «Таңдалғанды жылжыту» түймесін пайдаланыңыз.',
  'selection.note.exact':
    'Нақты позиция сақталған (ұяшық ортасы емес). Қарау немесе байлау оны торға тураламайды; жылжыту таңдалған ұяшық ортасына туралайды.',
  'selection.note.shared': {
    other:
      'Бұл ұяшықта тағы {count} құрылғы; барлық жазба ({total}) құрылғылар тізімінде бөлек сақталады.',
  },
  'selection.note.stale':
    'Сақталған {id} байланысы ағымдағы түгендеуде жоқ және көрінеді.',
  'selection.note.moving':
    'Жылжыту режимі: тордағы бос ұяшықты таңдаңыз. Бос емес ұяшықтар қабылданбайды; «Жылжытуды болдырмау» бастапқы позицияны сақтайды.',

  'binding.unbound': 'Активке байланбаған',
  'binding.missingLoading': '{id} (түгендеу жүктелуде…)',
  'binding.missingUnavailable': '{id} (түгендеу қолжетімсіз)',
  'binding.missingNotInInventory': '{id} (түгендеуде жоқ)',
  'binding.assetWithId': '{name} · {id}',
  'inventory.loading': 'Түгендеу жүктелуде…',
  'inventory.error':
    'Түгендеу қолжетімсіз. Сақталған байланыстар көрінеді және өзгермейді; өңдеуге немесе сақтауға болады.',
  'inventory.empty':
    'Түгендеу бос. Құрылғылар байланбай қала алады; сақталған байланыстар көрінеді.',
  'inventory.ready': {
    one: 'Түгендеуде қолжетімді активтер: {count}. Түгендеуде жоқ сақталған байланыстар көрінеді.',
    other:
      'Түгендеуде қолжетімді активтер: {count}. Түгендеуде жоқ сақталған байланыстар көрінеді.',
  },

  'actions.undo': 'Қайтару',
  'actions.move': 'Таңдалғанды жылжыту',
  'actions.cancelMove': 'Жылжытуды болдырмау',
  'actions.remove': 'Таңдалғанды жою',
  'actions.cancel': 'Болдырмау',
  'actions.saveNew': 'Кеңістік құру',
  'actions.saveEdit': 'Өзгерістерді сақтау',
  'actions.savingNew': 'Кеңістік құрылуда…',
  'actions.savingEdit': 'Өзгерістер сақталуда…',
  'status.added': 'Қосылды: {kind} — жол {row}, баған {col}.',
  'status.moved':
    'Жылжытылды: {kind} — жол {row}, баған {col}. ID және байлау өзгерген жоқ.',
  'status.moveCancelled': 'Жылжыту тоқтатылды. Құрылғы бастапқы позициясында қалады.',
  'status.moveMode':
    'Жылжыту режимі: тордың бос ұяшығын таңдаңыз. «Жылжытуды болдырмау» немесе Esc бастапқы позицияны сақтайды.',
  'status.assetBound': 'Активке байлау жаңартылды.',
  'status.assetCleared': 'Активке байлау тазартылды.',
  'status.restored': 'Қалпына келтірілді: {what}.',
  'status.removed':
    'Жойылды: {kind}. Нақты позициясына қайтару үшін «Қайтару» түймесін басыңыз.',
  'status.cleared': {
    other:
      'Тазартылды: {count} құрылғы. Орналасуды қалпына келтіру үшін «Қайтару» түймесін басыңыз.',
  },
  'undo.removed': 'Жойылды: {kind} ({id}).',
  'undo.cleared': { other: 'Тазартылды: {count} құрылғы.' },
  'undo.aria': 'Қайтару: {message}',
  'error.addFallback': 'Құрылғыны қосу мүмкін болмады.',
  'error.moveFallback': 'Бос ұяшықты таңдаңыз.',
  'error.saveNew': 'Кеңістікті құру мүмкін болмады.',
  'error.saveEdit': 'Кеңістікті сақтау мүмкін болмады.',
  'error.model.chooseSlot': 'Тор ұяшығын таңдаңыз.',
  'error.model.limit':
    'Кеңістікте ең көп дегенде {max} құрылғы болуы мүмкін. Алдымен біреуін жойыңыз.',
  'error.model.uniqueId': 'Бірегей компонент ID жасау мүмкін болмады. Қайталап көріңіз.',
  'error.model.occupied': 'Бұл ұяшық құрылғымен бос емес.',
  'error.model.chooseMove': 'Алдымен «Таңдалғанды жылжыту» түймесін таңдаңыз.',
  'error.model.missingSelected': 'Таңдалған құрылғы енді мұнда жоқ.',
  'error.model.targetOccupied':
    '{row}-жол, {col}-баған бос емес: {kind} ({id}). Бос ұяшықты таңдаңыз немесе жылжытуды болдырмаңыз.',

  'address.rowCol': 'жол {row}, баған {col}',
  'address.offGrid': 'тордан тыс',
  'cell.base': 'Жол {row}, баған {col}',
  'cell.emptySlot': 'бос ұяшық',
  'cell.addAction': '{kind} қосу',
  'cell.moveHereAction': 'таңдалған құрылғыны осында жылжыту',
  'cell.item': '{kind} ({id})',
  'cell.more': ', және тағы {count}',
  'cell.occupancy': { other: '{count} құрылғы' },
  'cell.selectedSuffix': ', таңдалған',
  'cell.moveOccupiedAction': 'бос емес; бос ұяшықты таңдаңыз',
  'cell.selectAction': 'құрылғыны таңдау',
  'records.empty': 'Әзірге құрылғы жоқ. Түрді таңдап, бос тор ұяшығын басыңыз.',
  'flags.shared': 'ортақ ұяшық',
  'flags.offGrid': 'тордан тыс',
  'record.meta': '{id} · x {x}, z {z} · {address} · {binding}',
  'record.aria':
    '{kind}, {id}, x {x}, z {z}, {address}, {binding}{flags}, құрылғыны таңдау',
  'summary.base': '{devices} · байланған: {bound}',
  'summary.shared': { other: ' · ортақ ұяшықтар: {count}' },
  'summary.offGrid': ' · тордан тыс: {count}',
  'deviceCount': { other: '{count} құрылғы' },

  'space.listFailed':
    'Сервер кеңістіктер тізімін бере алмады (HTTP {status}). Кіріктірілген бөлменің офлайн көшірмесі көрсетілді.',
  'space.pushUnreadable':
    '«{title}» осы құрылғыда қалды: сервер қосымша оқи алмайтын жауап қайтарды.',
  'space.pushConflict': '«{title}» серверде бар. Сервер көшірмесі көрсетілді.',
  'space.pushRejected': '«{title}» осы құрылғыда қалды: {message}',
  'space.pushRetry': '«{title}» әзірге тек осы құрылғыда. {message}',
  'space.titleShort': 'Кеңістікке атау беріңіз (кемінде 2 таңба).',
  'space.titleLong': 'Ең көбі {max} таңба қалдырыңыз.',
  'space.tooMany': 'Сізде {max} кеңістік бар. Алдымен біреуін жойыңыз.',
  'space.unreadable': 'Сервер қосымша оқи алмайтын жауап қайтарды. Ештеңе өзгертілген жоқ.',
  'space.createdOffline':
    'Бэкенд офлайн — кеңістік осы құрылғыда кэштеледі және келесі жүктеуде синхрондалады.',
  'space.missing': 'Бұл кеңістік енді жоқ.',
  'space.builtinDelete': 'Кіріктірілген бөлмені жоюға болмайды.',
  'space.alreadyDeleted': 'Бұл кеңістік серверде бұрын жойылған.',
  'space.deleteOffline':
    'Бэкенд офлайн. Кеңістік жойылған жоқ; байланыс қайта келгенде қайталап көріңіз.',
  'space.savedLocal': 'Осы құрылғыда сақталды; бэкенд қайта келгенде синхрондалады.',
  'space.updateOffline':
    'Бэкенд офлайн. Өзгерістер сақталған жоқ; байланыс қайта келгенде қайталап көріңіз.',

  'conn.bannerOffline':
    'API қолжетімсіз. Офлайн макет көрсетілді: тікелей оқиғалар, тәуекел бағалары және сақталған кеңістіктер қолжетімсіз.',
  'conn.retrying': 'Қайта әрекет жасалуда…',
  'conn.reconnected': 'Байланыс қалпына келтірілді. Тікелей деректер қайта қолжетімді.',
};

export const EDITOR_MESSAGES: Readonly<Record<Locale, Record<EditorMessageKey, Message>>> = {
  en: editorEn,
  ru,
  kk,
};

function isPlural(message: Message): message is PluralMessage {
  return typeof message === 'object' && message !== null && typeof message.other === 'string';
}

function formatParam(value: string | number, locale: Locale): string {
  if (typeof value === 'number' && Number.isFinite(value)) return formatNumber(value, locale);
  return String(value);
}

function interpolate(template: string, params: MessageParams | undefined, locale: Locale): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    return formatParam(params[name], locale);
  });
}

function countOf(params: MessageParams | undefined): number | null {
  const raw = params?.count;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** Isolated editor/space/banner lookup with EN fallback; numbers use Intl formatting. */
export function editorTranslate(
  locale: Locale,
  key: EditorMessageKey,
  params?: MessageParams,
): string {
  const active: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  const message = EDITOR_MESSAGES[active][key] ?? editorEn[key];
  if (!isPlural(message)) return interpolate(message, params, active);
  const count = countOf(params);
  const form = count === null
    ? message.other
    : message[new Intl.PluralRules(active).select(count) as PluralCategory] ?? message.other;
  return interpolate(form, params, active);
}

/** Active-locale lookup for the editor, known space notices and offline banner. */
export function editorT(
  key: EditorMessageKey,
  params?: MessageParams,
  locale: Locale = getLocale(),
): string {
  return editorTranslate(locale, key, params);
}

const KIND_KEYS: Record<string, { label: EditorMessageKey; short: EditorMessageKey }> = {
  rack: { label: 'kind.rack', short: 'kindShort.rack' },
  switch: { label: 'kind.switch', short: 'kindShort.switch' },
  pc: { label: 'kind.pc', short: 'kindShort.pc' },
  monitor: { label: 'kind.monitor', short: 'kindShort.monitor' },
  nas: { label: 'kind.nas', short: 'kindShort.nas' },
  cam: { label: 'kind.cam', short: 'kindShort.cam' },
  iot: { label: 'kind.iot', short: 'kindShort.iot' },
};

/** Known component kinds get localized display labels; unknown raw kinds stay verbatim. */
export function componentKindLabel(kind: string, locale: Locale = getLocale()): string {
  const keys = KIND_KEYS[kind];
  return keys ? editorTranslate(locale, keys.label) : kind;
}

export function componentKindShortLabel(kind: string, locale: Locale = getLocale()): string {
  const keys = KIND_KEYS[kind];
  return keys ? editorTranslate(locale, keys.short) : kind;
}

/**
 * Localize the known user-facing errors returned by roomEditorModel without editing the model.
 * Unknown error text returns null so callers can use their localized fallback.
 */
export function editorModelError(error: string | undefined, locale: Locale = getLocale()): string | null {
  if (!error) return null;
  switch (error) {
    case 'Choose a grid slot.':
      return editorTranslate(locale, 'error.model.chooseSlot');
    case 'Could not create a unique component id. Try again.':
      return editorTranslate(locale, 'error.model.uniqueId');
    case 'That slot already holds a device.':
      return editorTranslate(locale, 'error.model.occupied');
    case 'Choose Move selected first.':
      return editorTranslate(locale, 'error.model.chooseMove');
    case 'The selected device is no longer here.':
      return editorTranslate(locale, 'error.model.missingSelected');
    default:
      break;
  }
  const limit = /^A space can hold at most (\d+) devices\. Remove one before adding another\.$/.exec(error);
  if (limit) return editorTranslate(locale, 'error.model.limit', { max: Number(limit[1]) });
  const occupied =
    /^Row (\d+), column (\d+) is occupied by (.+?) \((.+)\)\. Choose an empty slot or cancel the move\.$/.exec(
      error,
    );
  if (occupied) {
    return editorTranslate(locale, 'error.model.targetOccupied', {
      row: Number(occupied[1]),
      col: Number(occupied[2]),
      kind: componentKindLabel(occupied[3], locale),
      id: occupied[4],
    });
  }
  return null;
}
