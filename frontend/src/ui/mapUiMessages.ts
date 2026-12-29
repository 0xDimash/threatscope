/**
 * Scoped EN/RU/KK messages for the Network map, Room panel controls, CVE status copy and API
 * status sentences. Kept out of the shared `i18n/` dictionaries so this wave owns its strings;
 * keys and placeholder shapes are checked for exact EN/RU/KK parity by `mapUiMessages.test.ts`.
 *
 * Plain text only: callers render with `textContent`/`setAttribute`. Raw inventory names, types,
 * IDs, IPs, queries and server detail are values, never keys, and stay untouched in placeholders.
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

export const mapEn = {
  // ----- dialog, layers, search and map chrome -----
  'map.title.network': 'Network map',
  'map.title.attackPath': 'Attack path',
  'map.layerGroupAria': 'Map layer',
  'map.layer.physical': 'Physical',
  'map.layer.logical': 'Logical',
  'map.search.placeholder': 'Search devices',
  'map.search.clearAria': 'Clear search',
  'map.search.resultsAria': 'Device search results',
  'map.side.showDetails': 'Show details',
  'map.side.hideDetails': 'Hide details',
  'map.zoom.in': 'Zoom in',
  'map.zoom.out': 'Zoom out',
  'map.zoom.fit': 'Fit',

  // ----- map nodes -----
  'map.node.internet': 'Internet',
  'map.node.outside': 'Outside the network',
  'map.node.pairRouter': '{count} as 1 router',
  'map.node.roleTarget': 'target of the attack',
  'map.node.rolePath': 'on the likely path',
  'map.node.roleExposed': 'could also be affected',
  'map.node.openCvesAria': { one: '{count} open CVE', other: '{count} open CVEs' },
  'map.node.cveBadge': '{count} CVE',
  'map.group.notRecorded': 'Subnet not recorded',

  // ----- side pane and legends -----
  'map.unnamedDevice': 'Unnamed device',
  'map.details.eventTitle': 'Event details',
  'map.details.title': 'Details',
  'map.status.eventInvestigation': 'Event investigation',
  'map.status.selectedDevice': 'Selected device',
  'map.status.noDeviceSelected': 'No device selected',
  'map.linksWarning.physicalSentence': 'No physical links are recorded.',
  'map.linksWarning.logicalSentence': 'No logical links are recorded.',
  'map.linksWarning.physicalStatus': 'No physical links recorded',
  'map.linksWarning.logicalStatus': 'No logical links recorded',
  'map.empty.selectDevice':
    'Select a device to see its addresses, connections and known vulnerabilities.',
  'map.legend.physical': 'Physical: lines are cables. Hold the pointer over one to see its ports.',
  'map.legend.logical':
    'Logical: lines join devices that talk to each other. A redundant pair counts as one router.',
  'map.legend.cveNumber':
    'The number on a device is how many known CVEs are still open on its exact version.',
  'map.device.model': 'Model',
  'map.device.version': 'Version',
  'map.device.address': 'Address',
  'map.device.noAddress': 'no address',
  'map.device.vlan': 'VLAN {vlan}',
  'map.device.openCves': 'Open CVEs',
  'map.device.openCveCount': '{count}',
  'map.device.versionNotConfirmed': 'Version not confirmed',
  'map.device.notChecked': 'Not checked',
  'map.device.detailsButton': 'Device details and CVEs',
  'map.device.cables': 'Cables',
  'map.device.talksTo': 'Talks to',
  'map.event.loadingPath': 'Working out the likely path…',
  'map.event.tryAgain': 'Try again',

  // ----- search results -----
  'map.search.noDevicesYet': 'No devices yet',
  'map.search.noDevicesTitle':
    'Device search uses the loaded inventory; no devices are loaded yet.',
  'map.search.deviceCount': { one: '{count} device', other: '{count} devices' },
  'map.search.progress': '{total} of {mapped}',
  'map.search.progressTitle': '{total} of {mapped} devices match',
  'map.search.noDevicesLoaded': 'No devices are loaded yet.',
  'map.search.noMatches': 'No devices match “{query}”.',
  'map.search.pairDetail': {
    one: 'redundant pair ({count} device)',
    other: 'redundant pair ({count} devices)',
  },
  'map.search.duplicateRow': 'device {ordinal} of {count} with this name/type',
  'map.search.duplicateName': {
    one: '{count} device shares this name',
    other: '{count} devices share this name',
  },

  // ----- known inventory kinds (unknown raw types stay untouched) -----
  'map.kind.device': 'Device',
  'map.kind.scada': 'SCADA',
  'map.kind.server': 'Server',
  'map.kind.gateway': 'Gateway',
  'map.kind.db': 'Database',
  'map.kind.service': 'Service',
  'map.kind.cctv': 'CCTV',
  'map.kind.external': 'External',
  'map.kind.district': 'District',

  // ----- Room panel controls -----
  'panels.hide': 'Hide the events panel',
  'panels.resizeAria': 'Resize the events panel',
  'panels.resizeTitle': 'Drag to resize; use arrow keys when focused',
  'panels.showTab': '‹ Events',
  'panels.showTabAria': 'Show the events panel',
  'panels.cardMinimise': 'Minimise the asset card',
  'panels.cardExpand': 'Expand the asset card',
  'panels.showPanels': 'Show panels · H',
  'panels.showPanelsAria': 'Show the panels (H)',

  // ----- CVE status copy -----
  'exposure.status.vulnerable': 'Still open on this device',
  'exposure.status.patched': 'Patched on this device',
  'exposure.status.possible': 'Possibly open: the version is not confirmed',
  'exposure.status.not_listed': 'This version is not listed as affected',
  'exposure.status.unknown': 'Not known: check this device for CVEs first',
  'exposure.badge.vulnerable': 'CVE open',
  'exposure.badge.patched': 'CVE patched',
  'exposure.badge.possible': 'CVE maybe open',
  'exposure.badge.not_listed': 'CVE not affected',
  'exposure.badge.unknown': 'CVE unchecked',

  // ----- API failure sentences and known action phrases -----
  'api.space404': 'That space no longer exists on the server.',
  'api.space409': 'The server already has a space with that id.',
  'api.invalidLayout': 'The server rejected this layout.',
  'api.invalidLayoutDetail': 'The server rejected this layout: {detail}',
  'api.refused': 'The server refused to {what} (HTTP {status}).',
  'api.busy': 'The server is busy (HTTP 429). Try again in a moment.',
  'api.serverProblem':
    'The server had a problem (HTTP {status}), so it could not {what}. Nothing was changed; try again in a moment.',
  'api.couldNot': 'The server could not {what} (HTTP {status}).',
  'api.device404':
    'The server does not know this device. Run "make seed" if the inventory changed.',
  'api.failureDetail': 'Could not {what}: {detail}.',
  'api.unreachable': 'The server could not be reached, so it could not {what}.',
  'api.action.saveSpace': 'save the space',
  'api.action.deleteSpace': 'delete the space',
  'api.action.loadRiskScores': 'load risk scores',
  'api.action.loadAssetRisk': 'load this asset’s risk',
  'api.action.saveDevice': 'save the device',
  'api.action.savePatchMark': 'save the patch mark',
  'api.action.checkCves': 'check for CVEs',
  'api.action.loadCves': 'load the CVEs',
  'api.action.analyseEvent': 'analyse the event',
  'api.action.workOutPath': 'work out the path',
} as const satisfies Record<string, Message>;

export type MapMessageKey = keyof typeof mapEn & string;

export const mapRu: Record<MapMessageKey, Message> = {
  // ----- dialog, layers, search and map chrome -----
  'map.title.network': 'Карта сети',
  'map.title.attackPath': 'Путь атаки',
  'map.layerGroupAria': 'Слой карты',
  'map.layer.physical': 'Физический',
  'map.layer.logical': 'Логический',
  'map.search.placeholder': 'Поиск устройств',
  'map.search.clearAria': 'Очистить поиск',
  'map.search.resultsAria': 'Результаты поиска устройств',
  'map.side.showDetails': 'Показать сведения',
  'map.side.hideDetails': 'Скрыть сведения',
  'map.zoom.in': 'Приблизить',
  'map.zoom.out': 'Отдалить',
  'map.zoom.fit': 'Вписать',

  // ----- map nodes -----
  'map.node.internet': 'Интернет',
  'map.node.outside': 'Вне сети',
  'map.node.pairRouter': '{count} как 1 маршрутизатор',
  'map.node.roleTarget': 'цель атаки',
  'map.node.rolePath': 'на вероятном пути',
  'map.node.roleExposed': 'также может быть затронуто',
  'map.node.openCvesAria': {
    one: '{count} открытая CVE',
    few: '{count} открытых CVE',
    many: '{count} открытых CVE',
    other: '{count} открытых CVE',
  },
  'map.node.cveBadge': '{count} CVE',
  'map.group.notRecorded': 'Подсеть не указана',

  // ----- side pane and legends -----
  'map.unnamedDevice': 'Устройство без имени',
  'map.details.eventTitle': 'Сведения о событии',
  'map.details.title': 'Сведения',
  'map.status.eventInvestigation': 'Расследование события',
  'map.status.selectedDevice': 'Выбранное устройство',
  'map.status.noDeviceSelected': 'Устройство не выбрано',
  'map.linksWarning.physicalSentence': 'Физические связи не записаны.',
  'map.linksWarning.logicalSentence': 'Логические связи не записаны.',
  'map.linksWarning.physicalStatus': 'Физические связи не записаны',
  'map.linksWarning.logicalStatus': 'Логические связи не записаны',
  'map.empty.selectDevice':
    'Выберите устройство, чтобы увидеть его адреса, подключения и известные уязвимости.',
  'map.legend.physical':
    'Физический: линии — кабели. Наведите указатель на линию, чтобы увидеть её порты.',
  'map.legend.logical':
    'Логический: линии соединяют устройства, которые обмениваются данными. Резервируемая пара считается одним маршрутизатором.',
  'map.legend.cveNumber':
    'Число на устройстве — сколько известных CVE всё ещё открыто для его точной версии.',
  'map.device.model': 'Модель',
  'map.device.version': 'Версия',
  'map.device.address': 'Адрес',
  'map.device.noAddress': 'нет адреса',
  'map.device.vlan': 'VLAN {vlan}',
  'map.device.openCves': 'Открытые CVE',
  'map.device.openCveCount': '{count}',
  'map.device.versionNotConfirmed': 'Версия не подтверждена',
  'map.device.notChecked': 'Не проверено',
  'map.device.detailsButton': 'Сведения об устройстве и CVE',
  'map.device.cables': 'Кабели',
  'map.device.talksTo': 'Связи с',
  'map.event.loadingPath': 'Определение вероятного пути…',
  'map.event.tryAgain': 'Попробовать снова',

  // ----- search results -----
  'map.search.noDevicesYet': 'Устройств пока нет',
  'map.search.noDevicesTitle':
    'Поиск использует загруженный инвентарь; устройства пока не загружены.',
  'map.search.deviceCount': {
    one: '{count} устройство',
    few: '{count} устройства',
    many: '{count} устройств',
    other: '{count} устройства',
  },
  'map.search.progress': '{total} из {mapped}',
  'map.search.progressTitle': 'Совпало: {total} из {mapped}',
  'map.search.noDevicesLoaded': 'Устройства ещё не загружены.',
  'map.search.noMatches': 'Нет устройств по запросу «{query}».',
  'map.search.pairDetail': {
    one: 'резервная пара ({count} устройство)',
    few: 'резервная пара ({count} устройства)',
    many: 'резервная пара ({count} устройств)',
    other: 'резервная пара ({count} устройства)',
  },
  'map.search.duplicateRow': 'устройство {ordinal} из {count} с таким именем/типом',
  'map.search.duplicateName': {
    one: '{count} устройство с таким именем',
    few: '{count} устройства с таким именем',
    many: '{count} устройств с таким именем',
    other: '{count} устройства с таким именем',
  },

  // ----- known inventory kinds -----
  'map.kind.device': 'Устройство',
  'map.kind.scada': 'SCADA',
  'map.kind.server': 'Сервер',
  'map.kind.gateway': 'Шлюз',
  'map.kind.db': 'База данных',
  'map.kind.service': 'Сервис',
  'map.kind.cctv': 'CCTV',
  'map.kind.external': 'Внешний',
  'map.kind.district': 'Район',

  // ----- Room panel controls -----
  'panels.hide': 'Скрыть панель событий',
  'panels.resizeAria': 'Изменить ширину панели событий',
  'panels.resizeTitle': 'Перетащите для изменения ширины; используйте стрелки в фокусе',
  'panels.showTab': '‹ События',
  'panels.showTabAria': 'Показать панель событий',
  'panels.cardMinimise': 'Свернуть карточку актива',
  'panels.cardExpand': 'Развернуть карточку актива',
  'panels.showPanels': 'Показать панели · H',
  'panels.showPanelsAria': 'Показать панели (H)',

  // ----- CVE status copy -----
  'exposure.status.vulnerable': 'Всё ещё открыта на этом устройстве',
  'exposure.status.patched': 'Исправлено на этом устройстве',
  'exposure.status.possible': 'Возможно, открыта: версия не подтверждена',
  'exposure.status.not_listed': 'Эта версия не указана как уязвимая',
  'exposure.status.unknown': 'Неизвестно: сначала проверьте это устройство на CVE',
  'exposure.badge.vulnerable': 'CVE открыта',
  'exposure.badge.patched': 'CVE исправлена',
  'exposure.badge.possible': 'CVE возможно открыта',
  'exposure.badge.not_listed': 'CVE не затрагивает',
  'exposure.badge.unknown': 'CVE не проверена',

  // ----- API failure sentences and known action phrases -----
  'api.space404': 'Это пространство больше не существует на сервере.',
  'api.space409': 'На сервере уже есть пространство с таким id.',
  'api.invalidLayout': 'Сервер отклонил эту компоновку.',
  'api.invalidLayoutDetail': 'Сервер отклонил эту компоновку: {detail}',
  'api.refused': 'Сервер отказался {what} (HTTP {status}).',
  'api.busy': 'Сервер занят (HTTP 429). Повторите попытку чуть позже.',
  'api.serverProblem':
    'Ошибка на сервере (HTTP {status}): не удалось {what}. Ничего не изменено; повторите попытку чуть позже.',
  'api.couldNot': 'Сервер не смог {what} (HTTP {status}).',
  'api.device404':
    'Сервер не знает это устройство. Запустите "make seed", если инвентарь изменился.',
  'api.failureDetail': 'Не удалось {what}: {detail}.',
  'api.unreachable': 'Сервер недоступен, поэтому не удалось {what}.',
  'api.action.saveSpace': 'сохранить пространство',
  'api.action.deleteSpace': 'удалить пространство',
  'api.action.loadRiskScores': 'загрузить оценки риска',
  'api.action.loadAssetRisk': 'загрузить риск этого актива',
  'api.action.saveDevice': 'сохранить устройство',
  'api.action.savePatchMark': 'сохранить отметку об исправлении',
  'api.action.checkCves': 'проверить наличие CVE',
  'api.action.loadCves': 'загрузить CVE',
  'api.action.analyseEvent': 'проанализировать событие',
  'api.action.workOutPath': 'определить путь',
};

export const mapKk: Record<MapMessageKey, Message> = {
  // ----- dialog, layers, search and map chrome -----
  'map.title.network': 'Желі картасы',
  'map.title.attackPath': 'Шабуыл жолы',
  'map.layerGroupAria': 'Карта қабаты',
  'map.layer.physical': 'Физикалық',
  'map.layer.logical': 'Логикалық',
  'map.search.placeholder': 'Құрылғыларды іздеу',
  'map.search.clearAria': 'Іздеуді тазалау',
  'map.search.resultsAria': 'Құрылғыларды іздеу нәтижелері',
  'map.side.showDetails': 'Мәліметтерді көрсету',
  'map.side.hideDetails': 'Мәліметтерді жасыру',
  'map.zoom.in': 'Жақындату',
  'map.zoom.out': 'Алыстату',
  'map.zoom.fit': 'Сыйғызу',

  // ----- map nodes -----
  'map.node.internet': 'Интернет',
  'map.node.outside': 'Желіден тыс',
  'map.node.pairRouter': '{count} бір маршрутизатор ретінде',
  'map.node.roleTarget': 'шабуыл нысаны',
  'map.node.rolePath': 'ықтимал жолда',
  'map.node.roleExposed': 'сондай-ақ әсер етуі мүмкін',
  'map.node.openCvesAria': { one: '{count} ашық CVE', other: '{count} ашық CVE' },
  'map.node.cveBadge': '{count} CVE',
  'map.group.notRecorded': 'Ішкі желі көрсетілмеген',

  // ----- side pane and legends -----
  'map.unnamedDevice': 'Атаусыз құрылғы',
  'map.details.eventTitle': 'Оқиға мәліметтері',
  'map.details.title': 'Мәліметтер',
  'map.status.eventInvestigation': 'Оқиғаны тергеу',
  'map.status.selectedDevice': 'Таңдалған құрылғы',
  'map.status.noDeviceSelected': 'Құрылғы таңдалмаған',
  'map.linksWarning.physicalSentence': 'Физикалық байланыстар жазылмаған.',
  'map.linksWarning.logicalSentence': 'Логикалық байланыстар жазылмаған.',
  'map.linksWarning.physicalStatus': 'Физикалық байланыстар жазылмаған',
  'map.linksWarning.logicalStatus': 'Логикалық байланыстар жазылмаған',
  'map.empty.selectDevice':
    'Құрылғының мекенжайларын, байланыстарын және белгілі осалдықтарын көру үшін оны таңдаңыз.',
  'map.legend.physical':
    'Физикалық: сызықтар — кабельдер. Порттарын көру үшін сызықтың үстіне меңзерді апарыңыз.',
  'map.legend.logical':
    'Логикалық: сызықтар бір-бірімен байланысатын құрылғыларды қосады. Резервтік жұп бір маршрутизатор болып есептеледі.',
  'map.legend.cveNumber':
    'Құрылғыдағы сан — оның нақты нұсқасында әлі де ашық тұрған белгілі CVE саны.',
  'map.device.model': 'Модель',
  'map.device.version': 'Нұсқа',
  'map.device.address': 'Мекенжай',
  'map.device.noAddress': 'мекенжай жоқ',
  'map.device.vlan': 'VLAN {vlan}',
  'map.device.openCves': 'Ашық CVE',
  'map.device.openCveCount': '{count}',
  'map.device.versionNotConfirmed': 'Нұсқа расталмаған',
  'map.device.notChecked': 'Тексерілмеген',
  'map.device.detailsButton': 'Құрылғы мәліметтері және CVE',
  'map.device.cables': 'Кабельдер',
  'map.device.talksTo': 'Байланысады',
  'map.event.loadingPath': 'Ықтимал жол анықталуда…',
  'map.event.tryAgain': 'Қайталап көру',

  // ----- search results -----
  'map.search.noDevicesYet': 'Әзірге құрылғы жоқ',
  'map.search.noDevicesTitle':
    'Іздеу жүктелген түгендеуді пайдаланады; әзірге құрылғылар жүктелмеген.',
  'map.search.deviceCount': { one: '{count} құрылғы', other: '{count} құрылғы' },
  'map.search.progress': '{total} / {mapped}',
  'map.search.progressTitle': 'Сәйкес: {total} / {mapped}',
  'map.search.noDevicesLoaded': 'Құрылғылар әлі жүктелмеген.',
  'map.search.noMatches': '«{query}» сұранысына сәйкес құрылғы жоқ.',
  'map.search.pairDetail': { one: 'резервтік жұп ({count} құрылғы)', other: 'резервтік жұп ({count} құрылғы)' },
  'map.search.duplicateRow': 'осы атау/түрдегі {count} құрылғының {ordinal}-і',
  'map.search.duplicateName': {
    one: '{count} құрылғының атауы бірдей',
    other: '{count} құрылғының атауы бірдей',
  },

  // ----- known inventory kinds -----
  'map.kind.device': 'Құрылғы',
  'map.kind.scada': 'SCADA',
  'map.kind.server': 'Сервер',
  'map.kind.gateway': 'Шлюз',
  'map.kind.db': 'Дерекқор',
  'map.kind.service': 'Қызмет',
  'map.kind.cctv': 'CCTV',
  'map.kind.external': 'Сыртқы',
  'map.kind.district': 'Аудан',

  // ----- Room panel controls -----
  'panels.hide': 'Оқиғалар панелін жасыру',
  'panels.resizeAria': 'Оқиғалар панелінің енін өзгерту',
  'panels.resizeTitle': 'Өлшемін өзгерту үшін сүйреңіз; фокус кезінде көрсеткі пернелерін пайдаланыңыз',
  'panels.showTab': '‹ Оқиғалар',
  'panels.showTabAria': 'Оқиғалар панелін көрсету',
  'panels.cardMinimise': 'Актив картасын жинақтау',
  'panels.cardExpand': 'Актив картасын жаю',
  'panels.showPanels': 'Панельдерді көрсету · H',
  'panels.showPanelsAria': 'Панельдерді көрсету (H)',

  // ----- CVE status copy -----
  'exposure.status.vulnerable': 'Бұл құрылғыда әлі ашық',
  'exposure.status.patched': 'Бұл құрылғыда түзетілген',
  'exposure.status.possible': 'Ашық болуы мүмкін: нұсқа расталмаған',
  'exposure.status.not_listed': 'Бұл нұсқа әсер ететіндер тізімінде жоқ',
  'exposure.status.unknown': 'Белгісіз: алдымен осы құрылғыны CVE бойынша тексеріңіз',
  'exposure.badge.vulnerable': 'CVE ашық',
  'exposure.badge.patched': 'CVE түзетілген',
  'exposure.badge.possible': 'CVE ашық болуы мүмкін',
  'exposure.badge.not_listed': 'CVE әсер етпейді',
  'exposure.badge.unknown': 'CVE тексерілмеген',

  // ----- API failure sentences and known action phrases -----
  'api.space404': 'Бұл кеңістік серверде енді жоқ.',
  'api.space409': 'Серверде мұндай id бар кеңістік бар.',
  'api.invalidLayout': 'Сервер бұл орналасуды қабылдамады.',
  'api.invalidLayoutDetail': 'Сервер бұл орналасуды қабылдамады: {detail}',
  'api.refused': 'Сервер {what} сұрауынан бас тартты (HTTP {status}).',
  'api.busy': 'Сервер бос емес (HTTP 429). Сәлден соң қайталап көріңіз.',
  'api.serverProblem':
    'Серверде қате болды (HTTP {status}), сондықтан {what} сұрауы орындалмады. Ештеңе өзгертілген жоқ; сәлден соң қайталап көріңіз.',
  'api.couldNot': 'Сервер {what} сұрауын орындай алмады (HTTP {status}).',
  'api.device404':
    'Сервер бұл құрылғыны білмейді. Түгендеу өзгерсе, "make seed" пәрменін іске қосыңыз.',
  'api.failureDetail': '{what} сұрауы орындалмады: {detail}.',
  'api.unreachable': 'Серверге қол жетпеді, сондықтан {what} сұрауы орындалмады.',
  'api.action.saveSpace': 'кеңістікті сақтау',
  'api.action.deleteSpace': 'кеңістікті жою',
  'api.action.loadRiskScores': 'тәуекел бағаларын жүктеу',
  'api.action.loadAssetRisk': 'осы активтің тәуекелін жүктеу',
  'api.action.saveDevice': 'құрылғыны сақтау',
  'api.action.savePatchMark': 'түзету белгісін сақтау',
  'api.action.checkCves': 'CVE тексеру',
  'api.action.loadCves': 'CVE жүктеу',
  'api.action.analyseEvent': 'оқиғаны талдау',
  'api.action.workOutPath': 'жолды анықтау',
};

export const MAP_DICTIONARIES: Readonly<Record<Locale, Record<MapMessageKey, Message>>> = {
  en: mapEn,
  ru: mapRu,
  kk: mapKk,
};

function isPluralMessage(message: Message): message is PluralMessage {
  return typeof message === 'object' && message !== null && typeof message.other === 'string';
}

const pluralRulesCache = new Map<Locale, Intl.PluralRules>();

function pluralForm(message: PluralMessage, locale: Locale, count: number): string {
  let rules = pluralRulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRulesCache.set(locale, rules);
  }
  const category = rules.select(count) as PluralCategory;
  return message[category] ?? message.other;
}

function interpolate(template: string, locale: Locale, params: MessageParams | undefined): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    return typeof value === 'number' && Number.isFinite(value) ? formatNumber(value, locale) : String(value);
  });
}

function renderMessage(message: Message, locale: Locale, params: MessageParams | undefined): string {
  if (!isPluralMessage(message)) return interpolate(message, locale, params);
  const raw = params?.count;
  const count = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : null;
  const form = count === null || !Number.isFinite(count) ? message.other : pluralForm(message, locale, count);
  return interpolate(form, locale, params);
}

export function mapTranslate(
  locale: Locale,
  key: MapMessageKey,
  params?: MessageParams,
  dictionary: Partial<Record<MapMessageKey, Message>> = MAP_DICTIONARIES[locale] ?? mapEn,
): string {
  const safeLocale: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  const own = Object.prototype.hasOwnProperty.call(dictionary, key) ? dictionary[key] : undefined;
  const message = own ?? mapEn[key];
  return message === undefined ? String(key) : renderMessage(message, safeLocale, params);
}

/** Typed translation against the active locale from `i18n`. Plain text, never HTML. */
export function mapT(key: MapMessageKey, params?: MessageParams): string {
  return mapTranslate(getLocale(), key, params);
}

const KNOWN_KIND_KEYS: Record<string, MapMessageKey> = {
  scada: 'map.kind.scada',
  server: 'map.kind.server',
  gateway: 'map.kind.gateway',
  db: 'map.kind.db',
  service: 'map.kind.service',
  cctv: 'map.kind.cctv',
  external: 'map.kind.external',
  district: 'map.kind.district',
};

/** Translate only the known fixed kind labels; unknown inventory types keep the raw label. */
export function networkKindLabelText(kind: unknown, fallbackLabel: string): string {
  const raw = typeof kind === 'string' ? kind.trim().toLowerCase() : '';
  if (!raw) return mapT('map.kind.device');
  const key = KNOWN_KIND_KEYS[raw];
  return key ? mapT(key) : fallbackLabel;
}

export interface SearchResultDetailSource {
  kind: string;
  kindLabel: string;
  pairSize: number;
  duplicateNameCount: number;
  duplicateRowOrdinal: number;
  duplicateRowCount: number;
}

/** Localized result context, matching the original search result detail semantics exactly. */
export function networkResultDetail(result: SearchResultDetailSource): string {
  const parts = [networkKindLabelText(result.kind, result.kindLabel)];
  if (result.pairSize > 1) parts.push(mapT('map.search.pairDetail', { count: result.pairSize }));
  if (result.duplicateRowCount > 1) {
    parts.push(mapT('map.search.duplicateRow', {
      ordinal: result.duplicateRowOrdinal,
      count: result.duplicateRowCount,
    }));
  } else if (result.duplicateNameCount > 1) {
    parts.push(mapT('map.search.duplicateName', { count: result.duplicateNameCount }));
  }
  return parts.join(' · ');
}
