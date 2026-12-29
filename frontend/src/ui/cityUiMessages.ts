/**
 * City-local EN/RU/KK copy for the standalone Northspar campus view.
 *
 * The shared `i18n` dictionaries belong to the shell wave; this module keeps City-only UI text
 * local and typed with exact EN/RU/KK parity. Proper site names, building/event IDs, floor levels
 * (including Aster's canonical L0-L39 labels) and routes stay raw model identifiers and never pass
 * through translation. Only authored fictional presentation text (kinds, summaries, non-Aster
 * floor names, notes) is localized, keyed by model id with the raw value as fallback.
 */
import { formatNumber, getLocale, type Locale } from '../i18n';
import type { Message, MessageParams, PluralCategory, PluralMessage } from '../i18n/types';
import type { CityBuildingId, CityCategoryId, CityTimeWindowId } from './cityData';

export const cityEn = {
  'city.title': 'Northspar after hours',
  'city.lead': 'Fictional campus. Authored events are shown as logical links, not live routes.',
  'city.metaAria': 'Provenance and dataset size',
  'city.provenance': 'Synthetic · not observed',
  'city.factBuildings': { one: 'building', other: 'buildings' },
  'city.factEvents': { one: 'synthetic event', other: 'synthetic events' },
  'city.factWindow': 'window',
  'city.controlsAria': 'Filter synthetic events',
  'city.categoryLabel': 'Event category',
  'city.all': 'All',
  'city.category.probe': 'Probe',
  'city.category.access': 'Access',
  'city.category.transfer': 'Transfer',
  'city.category.disruption': 'Disruption',
  'city.category.policy': 'Policy',
  'city.allCategoriesAria': {
    one: 'All categories, {count} synthetic event',
    other: 'All categories, {count} synthetic events',
  },
  'city.categoryAria': {
    one: '{category} category, {count} synthetic event',
    other: '{category} category, {count} synthetic events',
  },
  'city.windowLabel': 'Time window',
  'city.window.all': 'Full night',
  'city.window.evening': '20:00–23:00',
  'city.window.late': '23:00–02:00',
  'city.window.dawn': '02:00–05:30',
  'city.window.allAria': 'Full night, 20:00 to 05:30',
  'city.window.eveningAria': 'Time window 20:00 to 23:00',
  'city.window.lateAria': 'Time window 23:00 to 02:00',
  'city.window.dawnAria': 'Time window 02:00 to 05:30',
  'city.mapAria':
    'Isometric map of {buildings} fictional Northspar campus buildings. Arcs show logical links in authored synthetic events, not observed routes. Select a building to inspect it.',
  'city.shownEvents': '{visible} of {total} synthetic events shown',
  'city.noMatches': 'No synthetic events match this filter',
  'city.reset': 'Reset view',
  'city.stageHint': 'Select a building.',
  'city.mapHint':
    'Map controls: zoom in, zoom out and Fit. When zoomed, focus the map and use arrow keys, drag the background, or use the pan buttons. Fit returns to the full map without resetting filters or selection.',
  'city.zoomGroupAria': 'Map zoom',
  'city.zoomInAria': 'Zoom in map',
  'city.zoomOutAria': 'Zoom out map',
  'city.fitAria': 'Fit full map',
  'city.fitShort': 'Fit',
  'city.panGroupAria': 'Pan zoomed map',
  'city.panUpAria': 'Pan map up',
  'city.panDownAria': 'Pan map down',
  'city.panLeftAria': 'Pan map left',
  'city.panRightAria': 'Pan map right',
  'city.announce.zoom': 'Map zoom {percent}%.',
  'city.announce.fit': 'Full map shown. Filters and selection kept.',
  'city.legend': 'Legend',
  'city.legendNote':
    'Logical links only — not physical routes, live traffic or proof of cause.',
  'city.inspectorAria': 'Building inspector',
  'city.ledgerTitle': 'Synthetic event ledger',
  'city.ledgerCount': '{shown} / {total} shown',
  'city.ledgerNote': 'Authored fictional events; source → destination is logical.',
  'city.eventListAria': 'Filtered synthetic events',
  'city.floorCount': { one: '{count} floor', other: '{count} floors' },
  'city.visibleEventCount': {
    one: '{count} visible synthetic event',
    other: '{count} visible synthetic events',
  },
  'city.eventCount': { one: '{padded} event', other: '{padded} events' },
  'city.ariaSelectedReturn':
    'Selected. Press Enter or Space to return to the campus index.',
  'city.ariaInspect': 'Press Enter or Space to inspect it.',
  'city.buildingAria':
    '{name}, fictional {kind}, {floors}, {events} touching this building. {action}',
  'city.inspectBuildingAria':
    'Inspect {name}, fictional {kind}, {floors}, {events} touching it.',
  'city.campusIndex': 'Campus index',
  'city.campusIndexSummary':
    'Select a building to inspect its authored floors and synthetic events.',
  'city.buildingKicker': 'Building {index} / {total} · {kind}',
  'city.back': '← Campus index',
  'city.backAria': 'Back to campus index',
  'city.touchStat': '{touching} of {visible} visible synthetic events touch this building.',
  'city.openFloor': 'Open floor {level}',
  'city.openFloorAria':
    'Open floor {level} in the fictional Aster Tower office model. Opens only that floor; no City event is transferred.',
  'city.openFloorNote':
    'Opens only this fictional floor in the office model; no City event or telemetry is transferred.',
  'city.floorsAria': '{name} fictional floors',
  'city.floorRowAria': '{level}, {name}: {events}',
  'city.floorDetail': '{level} · {name} — {events} on this floor.',
  'city.jumpToFloor': 'Jump to floor',
  'city.groupsAria': '{name} grouped floor uses across {floors}',
  'city.groupAria': '{range}, {use}: {floors}, {events}.',
  'city.groupMeta': '{floors} · {events}',
  'city.eventAria':
    '{id}, {time}, {category}. {source} {sourceFloor} to {target} {targetFloor}. Authored synthetic logical link. Press to focus this link.',
  'city.emptyFiltered': 'No authored events match {category} in {window}.',
  'city.announce.selectionCleared': 'Selection cleared.',
  'city.announce.filters':
    '{category}, {window}. {visible} of {total} synthetic events shown.',
  'city.announce.reset': 'View reset. {visible} of {total} synthetic events shown.',
  'city.announce.backToIndex': 'Campus index. Building selection cleared.',
  'city.announce.selectionClearedIndex':
    'Building selection cleared. Campus index shown.',
  'city.announce.buildingSelected':
    '{name} selected. {events} touch this building out of {visible} shown.',
  'city.announce.linkCleared': '{id} link focus cleared.',
  'city.announce.linkSelected':
    '{id} selected: {category} event at {time}, {source} to {target}. {target} shown in the inspector.',

  'city.kind.archive': 'Civic archive',
  'city.kind.signal': 'Communications',
  'city.kind.relay': 'Offline storage',
  'city.kind.grid': 'Utilities',
  'city.kind.clinic': 'Health services',
  'city.kind.transit': 'Fleet depot',
  'city.kind.permit': 'Public counter',
  'city.kind.aster': 'Office tower',
  'city.summary.archive': 'Fictional records stack and reading rooms.',
  'city.summary.signal': 'Fictional dispatch and relay rooms.',
  'city.summary.relay': 'Fictional vault and loading bay.',
  'city.summary.grid': 'Fictional plant, switch room and control gallery.',
  'city.summary.clinic': 'Fictional clinic, pharmacy and wards.',
  'city.summary.transit': 'Fictional vehicle hall and dispatch mezzanine.',
  'city.summary.permit': 'Fictional public hall, counters and hearing room.',
  'city.summary.aster':
    'Fictional 40-floor office tower; labels follow the authored model, height compressed on the map.',

  'city.floor.archive.L01': 'Intake desk',
  'city.floor.archive.L02': 'Records store',
  'city.floor.archive.L03': 'Records store',
  'city.floor.archive.L04': 'Index room',
  'city.floor.archive.L05': 'Reading room',
  'city.floor.signal.L01': 'Equipment bay',
  'city.floor.signal.L02': 'Relay room',
  'city.floor.signal.L03': 'Dispatch desk',
  'city.floor.relay.L01': 'Loading bay',
  'city.floor.relay.L02': 'Vault',
  'city.floor.grid.L01': 'Plant hall',
  'city.floor.grid.L02': 'Switch room',
  'city.floor.grid.L03': 'Control gallery',
  'city.floor.clinic.L01': 'Pharmacy',
  'city.floor.clinic.L02': 'Clinic',
  'city.floor.clinic.L03': 'Ward',
  'city.floor.clinic.L04': 'Ward',
  'city.floor.transit.L01': 'Vehicle hall',
  'city.floor.transit.L02': 'Dispatch mezzanine',
  'city.floor.permit.L01': 'Public hall',
  'city.floor.permit.L02': 'Counters',
  'city.floor.permit.L03': 'Hearing room',

  'city.note.SIM-001': 'Authored directory poll from the fictional vault to the archive index.',
  'city.note.SIM-002': 'Synthetic sign-in record between two fictional public counters.',
  'city.note.SIM-003': 'Authored catalogue batch sent from the archive index to the vault.',
  'city.note.SIM-004': 'Synthetic status poll between utilities and dispatch.',
  'city.note.SIM-005': 'Fictional cooling-check gap logged from the switch room to the ward.',
  'city.note.SIM-006': 'Synthetic depot sign-in recorded at the plant hall.',
  'city.note.SIM-007': 'Authored ward supply list copied to the records store.',
  'city.note.SIM-008': 'Fictional counter outage noted from the vehicle hall.',
  'city.note.SIM-009': 'Authored retention flag attached to a hearing-room copy.',
  'city.note.SIM-010': 'Synthetic directory poll from dispatch to the vault.',
  'city.note.SIM-011': 'Fictional pharmacy sign-in recorded at the records store.',
  'city.note.SIM-012': 'Authored dispatch manifest sent to the mezzanine.',
  'city.note.SIM-013': 'Fictional power-check gap recorded by the vault.',
  'city.note.SIM-014': 'Authored backup-copy flag from the vault to records.',
  'city.note.SIM-015': 'Fictional retention hold placed between the vault and public hall.',
  'city.note.SIM-016': 'Fictional courier-list flag from the clinic to dispatch.',
  'city.note.SIM-017': 'Synthetic catalogue poll from records to the switch room.',
  'city.note.SIM-018': 'Synthetic reading-room sign-in recorded at the hearing room.',
  'city.note.SIM-019': 'Authored permit batch sent from the public hall to dispatch.',
  'city.note.SIM-020': 'Fictional equipment-bay silence flagged to the control gallery.',
  'city.note.SIM-021': 'Authored operations-index batch from the fictional tower to the archive.',
  'city.note.SIM-022': 'Synthetic sky-commons poll from dispatch to the fictional tower.',
  'city.note.SIM-023':
    'Fictional power-check gap flagged from the tower operations floor to the control gallery.',
} satisfies Record<string, Message>;

export type CityMessageKey = keyof typeof cityEn & string;

export const cityRu: Record<CityMessageKey, Message> = {
  'city.title': 'Northspar после закрытия',
  'city.lead':
    'Вымышленный кампус. Авторские события показаны как логические связи, а не живые маршруты.',
  'city.metaAria': 'Источник данных и размер набора',
  'city.provenance': 'Синтетика · не наблюдение',
  'city.factBuildings': {
    one: 'здание',
    few: 'здания',
    many: 'зданий',
    other: 'здания',
  },
  'city.factEvents': {
    one: 'синтетическое событие',
    few: 'синтетических события',
    many: 'синтетических событий',
    other: 'синтетического события',
  },
  'city.factWindow': 'интервал',
  'city.controlsAria': 'Фильтр синтетических событий',
  'city.categoryLabel': 'Категория события',
  'city.all': 'Все',
  'city.category.probe': 'Зондирование',
  'city.category.access': 'Доступ',
  'city.category.transfer': 'Передача',
  'city.category.disruption': 'Сбой',
  'city.category.policy': 'Политика',
  'city.allCategoriesAria': {
    one: 'Все категории, {count} синтетическое событие',
    few: 'Все категории, {count} синтетических события',
    many: 'Все категории, {count} синтетических событий',
    other: 'Все категории, {count} синтетического события',
  },
  'city.categoryAria': {
    one: 'Категория «{category}», {count} синтетическое событие',
    few: 'Категория «{category}», {count} синтетических события',
    many: 'Категория «{category}», {count} синтетических событий',
    other: 'Категория «{category}», {count} синтетического события',
  },
  'city.windowLabel': 'Временное окно',
  'city.window.all': 'Вся ночь',
  'city.window.evening': '20:00–23:00',
  'city.window.late': '23:00–02:00',
  'city.window.dawn': '02:00–05:30',
  'city.window.allAria': 'Вся ночь, 20:00–05:30',
  'city.window.eveningAria': 'Окно 20:00–23:00',
  'city.window.lateAria': 'Окно 23:00–02:00',
  'city.window.dawnAria': 'Окно 02:00–05:30',
  'city.mapAria':
    'Изометрическая карта вымышленного кампуса Northspar: {buildings} зданий. Дуги показывают логические связи авторских синтетических событий, а не наблюдаемые маршруты. Выберите здание для осмотра.',
  'city.shownEvents': 'Показано {visible} из {total} синтетических событий',
  'city.noMatches': 'Нет синтетических событий по этому фильтру',
  'city.reset': 'Сбросить вид',
  'city.stageHint': 'Выберите здание.',
  'city.mapHint':
    'Управление картой: приблизить, отдалить и «Вписать». В приближённом виде сфокусируйте карту и используйте стрелки, перетаскивание фона или кнопки панорамирования. «Вписать» возвращает всю карту, не сбрасывая фильтры и выделение.',
  'city.zoomGroupAria': 'Масштаб карты',
  'city.zoomInAria': 'Приблизить карту',
  'city.zoomOutAria': 'Отдалить карту',
  'city.fitAria': 'Показать всю карту',
  'city.fitShort': 'Вписать',
  'city.panGroupAria': 'Панорамирование приближённой карты',
  'city.panUpAria': 'Сдвинуть карту вверх',
  'city.panDownAria': 'Сдвинуть карту вниз',
  'city.panLeftAria': 'Сдвинуть карту влево',
  'city.panRightAria': 'Сдвинуть карту вправо',
  'city.announce.zoom': 'Масштаб карты {percent}%.',
  'city.announce.fit': 'Показана вся карта. Фильтры и выделение сохранены.',
  'city.legend': 'Легенда',
  'city.legendNote':
    'Только логические связи — не физические маршруты, живой трафик и не доказательство причины.',
  'city.inspectorAria': 'Инспектор здания',
  'city.ledgerTitle': 'Журнал синтетических событий',
  'city.ledgerCount': 'Показано {shown} / {total}',
  'city.ledgerNote':
    'Авторские вымышленные события; «источник → назначение» — логическая связь.',
  'city.eventListAria': 'Отфильтрованные синтетические события',
  'city.floorCount': {
    one: '{count} этаж',
    few: '{count} этажа',
    many: '{count} этажей',
    other: '{count} этажа',
  },
  'city.visibleEventCount': {
    one: '{count} видимое синтетическое событие',
    few: '{count} видимых синтетических события',
    many: '{count} видимых синтетических событий',
    other: '{count} видимого синтетического события',
  },
  'city.eventCount': {
    one: '{padded} событие',
    few: '{padded} события',
    many: '{padded} событий',
    other: '{padded} события',
  },
  'city.ariaSelectedReturn':
    'Выбрано. Нажмите Enter или Пробел, чтобы вернуться к индексу кампуса.',
  'city.ariaInspect': 'Нажмите Enter или Пробел, чтобы осмотреть.',
  'city.buildingAria':
    '{name}, вымышленное здание: {kind}, {floors}. События, затрагивающие здание: {events}. {action}',
  'city.inspectBuildingAria':
    'Осмотреть {name}, вымышленное здание: {kind}, {floors}. События, затрагивающие здание: {events}.',
  'city.campusIndex': 'Индекс кампуса',
  'city.campusIndexSummary':
    'Выберите здание, чтобы осмотреть его авторские этажи и синтетические события.',
  'city.buildingKicker': 'Здание {index} / {total} · {kind}',
  'city.back': '← Индекс кампуса',
  'city.backAria': 'Назад к индексу кампуса',
  'city.touchStat': 'Совпадений: {touching} из {visible} видимых синтетических событий.',
  'city.openFloor': 'Открыть этаж {level}',
  'city.openFloorAria':
    'Открыть этаж {level} в вымышленной модели офиса Aster Tower. Открывается только этот этаж; событие City не переносится.',
  'city.openFloorNote':
    'Открывается только этот вымышленный этаж модели офиса; событие или телеметрия City не переносятся.',
  'city.floorsAria': 'Вымышленные этажи: {name}',
  'city.floorRowAria': '{level}, {name}: {events}',
  'city.floorDetail': '{level} · {name} — {events} на этом этаже.',
  'city.jumpToFloor': 'Перейти на этаж',
  'city.groupsAria': '{name}: группы этажей, всего {floors}',
  'city.groupAria': '{range}, {use}: {floors}, {events}.',
  'city.groupMeta': '{floors} · {events}',
  'city.eventAria':
    '{id}, {time}, {category}. {source} {sourceFloor} → {target} {targetFloor}. Авторская синтетическая логическая связь. Нажмите, чтобы выделить эту связь.',
  'city.emptyFiltered': 'Нет авторских событий: {category} · {window}.',
  'city.announce.selectionCleared': 'Выделение снято.',
  'city.announce.filters':
    '{category}, {window}. Показано {visible} из {total} синтетических событий.',
  'city.announce.reset':
    'Вид сброшен. Показано {visible} из {total} синтетических событий.',
  'city.announce.backToIndex': 'Индекс кампуса. Выделение здания снято.',
  'city.announce.selectionClearedIndex':
    'Выделение здания снято. Показан индекс кампуса.',
  'city.announce.buildingSelected':
    '{name} выбрано. События, затрагивающие здание: {events} из {visible} показанных.',
  'city.announce.linkCleared': 'Фокус связи {id} снят.',
  'city.announce.linkSelected':
    '{id} выбрано: событие «{category}» в {time}, {source} → {target}. {target} показано в инспекторе.',

  'city.kind.archive': 'Городской архив',
  'city.kind.signal': 'Связь',
  'city.kind.relay': 'Автономное хранилище',
  'city.kind.grid': 'Коммунальные сети',
  'city.kind.clinic': 'Здравоохранение',
  'city.kind.transit': 'Автопарк',
  'city.kind.permit': 'Общественная приёмная',
  'city.kind.aster': 'Офисная башня',
  'city.summary.archive': 'Вымышленное книгохранилище и читальные залы.',
  'city.summary.signal': 'Вымышленные диспетчерская и ретрансляционные комнаты.',
  'city.summary.relay': 'Вымышленное хранилище и погрузочная зона.',
  'city.summary.grid': 'Вымышленный энергоблок, щитовая и диспетчерская галерея.',
  'city.summary.clinic': 'Вымышленная клиника, аптека и палаты.',
  'city.summary.transit': 'Вымышленный автозал и диспетчерский мезонин.',
  'city.summary.permit': 'Вымышленный общественный зал, окна и зал слушаний.',
  'city.summary.aster':
    'Вымышленная 40-этажная офисная башня; подписи по авторской модели, высота сжата на карте.',

  'city.floor.archive.L01': 'Приёмка',
  'city.floor.archive.L02': 'Хранилище записей',
  'city.floor.archive.L03': 'Хранилище записей',
  'city.floor.archive.L04': 'Комната указателей',
  'city.floor.archive.L05': 'Читальный зал',
  'city.floor.signal.L01': 'Аппаратная',
  'city.floor.signal.L02': 'Ретрансляционная',
  'city.floor.signal.L03': 'Диспетчерский пульт',
  'city.floor.relay.L01': 'Погрузочная зона',
  'city.floor.relay.L02': 'Хранилище',
  'city.floor.grid.L01': 'Машинный зал',
  'city.floor.grid.L02': 'Щитовая',
  'city.floor.grid.L03': 'Галерея управления',
  'city.floor.clinic.L01': 'Аптека',
  'city.floor.clinic.L02': 'Клиника',
  'city.floor.clinic.L03': 'Палата',
  'city.floor.clinic.L04': 'Палата',
  'city.floor.transit.L01': 'Автозал',
  'city.floor.transit.L02': 'Диспетчерский мезонин',
  'city.floor.permit.L01': 'Общественный зал',
  'city.floor.permit.L02': 'Окна обслуживания',
  'city.floor.permit.L03': 'Зал слушаний',

  'city.note.SIM-001': 'Авторский опрос каталога из вымышленного хранилища в архивный указатель.',
  'city.note.SIM-002': 'Синтетическая запись входа между двумя вымышленными общественными окнами.',
  'city.note.SIM-003': 'Авторский пакет каталога, отправленный из архивного указателя в хранилище.',
  'city.note.SIM-004': 'Синтетический опрос состояния между коммунальными сетями и диспетчерской.',
  'city.note.SIM-005': 'Вымышленный пропуск проверки охлаждения: из щитовой в палату.',
  'city.note.SIM-006': 'Синтетическая запись входа автопарка в машинном зале.',
  'city.note.SIM-007': 'Авторский список снабжения палаты, скопированный в хранилище записей.',
  'city.note.SIM-008': 'Вымышленный сбой окна обслуживания, отмеченный из автозала.',
  'city.note.SIM-009': 'Авторский флаг хранения, привязанный к копии зала слушаний.',
  'city.note.SIM-010': 'Синтетический опрос каталога из диспетчерской в хранилище.',
  'city.note.SIM-011': 'Вымышленная запись входа аптеки в хранилище записей.',
  'city.note.SIM-012': 'Авторский диспетчерский манифест, отправленный в мезонин.',
  'city.note.SIM-013': 'Вымышленный пропуск проверки питания, записанный хранилищем.',
  'city.note.SIM-014': 'Авторский флаг резервной копии из хранилища в архив записей.',
  'city.note.SIM-015': 'Вымышленная блокировка хранения между хранилищем и общественным залом.',
  'city.note.SIM-016': 'Вымышленный флаг списка курьеров из клиники в диспетчерскую.',
  'city.note.SIM-017': 'Синтетический опрос каталога из архива записей в щитовую.',
  'city.note.SIM-018': 'Синтетическая запись входа читального зала в зале слушаний.',
  'city.note.SIM-019': 'Авторский пакет заявок, отправленный из общественного зала в диспетчерскую.',
  'city.note.SIM-020': 'Вымышленное молчание аппаратной, отмеченное в галерее управления.',
  'city.note.SIM-021': 'Авторский пакет операционного индекса из вымышленной башни в архив.',
  'city.note.SIM-022': 'Синтетический опрос небесного холла из диспетчерской в вымышленную башню.',
  'city.note.SIM-023':
    'Вымышленный пропуск проверки питания: с операционного этажа башни в галерею управления.',
};

export const cityKk: Record<CityMessageKey, Message> = {
  'city.title': 'Northspar жабылғаннан кейін',
  'city.lead':
    'Ойдан шығарылған кампус. Авторлық оқиғалар тікелей маршрут емес, логикалық байланыс ретінде көрсетіледі.',
  'city.metaAria': 'Дереккөз және жиынтық көлемі',
  'city.provenance': 'Синтетика · бақыланған емес',
  'city.factBuildings': { one: 'ғимарат', other: 'ғимарат' },
  'city.factEvents': { one: 'синтетикалық оқиға', other: 'синтетикалық оқиға' },
  'city.factWindow': 'аралығы',
  'city.controlsAria': 'Синтетикалық оқиғаларды сүзу',
  'city.categoryLabel': 'Оқиға санаты',
  'city.all': 'Барлығы',
  'city.category.probe': 'Зондтау',
  'city.category.access': 'Кіру',
  'city.category.transfer': 'Беріліс',
  'city.category.disruption': 'Үзіліс',
  'city.category.policy': 'Саясат',
  'city.allCategoriesAria': {
    one: 'Барлық санаттар, {count} синтетикалық оқиға',
    other: 'Барлық санаттар, {count} синтетикалық оқиға',
  },
  'city.categoryAria': {
    one: '«{category}» санаты, {count} синтетикалық оқиға',
    other: '«{category}» санаты, {count} синтетикалық оқиға',
  },
  'city.windowLabel': 'Уақыт терезесі',
  'city.window.all': 'Барлық түн',
  'city.window.evening': '20:00–23:00',
  'city.window.late': '23:00–02:00',
  'city.window.dawn': '02:00–05:30',
  'city.window.allAria': 'Барлық түн, 20:00–05:30',
  'city.window.eveningAria': '20:00–23:00 аралығы',
  'city.window.lateAria': '23:00–02:00 аралығы',
  'city.window.dawnAria': '02:00–05:30 аралығы',
  'city.mapAria':
    'Northspar ойдан шығарылған кампусының {buildings} ғимараты бар изометриялық карта. Доғалар авторлық синтетикалық оқиғалардағы логикалық байланысты көрсетеді, бақыланған маршрут емес. Қарау үшін ғимаратты таңдаңыз.',
  'city.shownEvents': '{total} синтетикалық оқиғаның {visible} көрсетілді',
  'city.noMatches': 'Бұл сүзгіге синтетикалық оқиғалар сәйкес келмейді',
  'city.reset': 'Көріністі қалпына келтіру',
  'city.stageHint': 'Ғимаратты таңдаңыз.',
  'city.mapHint':
    'Карта басқаруы: үлкейту, кішірейту және «Сыйғызу». Үлкейтілгенде картаға фокус жасап, көрсеткілерді, фонды сүйреуді немесе панорамалау түймелерін қолданыңыз. «Сыйғызу» сүзгілер мен таңдауды сақтап, толық картаны қайтарады.',
  'city.zoomGroupAria': 'Карта масштабы',
  'city.zoomInAria': 'Картаны үлкейту',
  'city.zoomOutAria': 'Картаны кішірейту',
  'city.fitAria': 'Толық картаны көрсету',
  'city.fitShort': 'Сыйғызу',
  'city.panGroupAria': 'Үлкейтілген картаны панорамалау',
  'city.panUpAria': 'Картаны жоғары жылжыту',
  'city.panDownAria': 'Картаны төмен жылжыту',
  'city.panLeftAria': 'Картаны солға жылжыту',
  'city.panRightAria': 'Картаны оңға жылжыту',
  'city.announce.zoom': 'Карта масштабы {percent}%.',
  'city.announce.fit': 'Толық карта көрсетілді. Сүзгілер мен таңдау сақталды.',
  'city.legend': 'Аңыз',
  'city.legendNote':
    'Тек логикалық байланыстар — физикалық маршрут, тікелей трафик немесе себеп дәлелі емес.',
  'city.inspectorAria': 'Ғимарат инспекторы',
  'city.ledgerTitle': 'Синтетикалық оқиғалар журналы',
  'city.ledgerCount': '{shown} / {total} көрсетілді',
  'city.ledgerNote':
    'Авторлық ойдан шығарылған оқиғалар; «дереккөз → мақсат» — логикалық байланыс.',
  'city.eventListAria': 'Сүзілген синтетикалық оқиғалар',
  'city.floorCount': { one: '{count} қабат', other: '{count} қабат' },
  'city.visibleEventCount': {
    one: '{count} көрінетін синтетикалық оқиға',
    other: '{count} көрінетін синтетикалық оқиға',
  },
  'city.eventCount': { one: '{padded} оқиға', other: '{padded} оқиға' },
  'city.ariaSelectedReturn':
    'Таңдалды. Кампус индексіне оралу үшін Enter немесе Пробел басыңыз.',
  'city.ariaInspect': 'Қарау үшін Enter немесе Пробел басыңыз.',
  'city.buildingAria':
    '{name}, ойдан шығарылған ғимарат: {kind}, {floors}, {events} осы ғимаратқа қатысады. {action}',
  'city.inspectBuildingAria':
    '{name} ғимаратын қарау: ойдан шығарылған {kind}, {floors}, {events} оған қатысады.',
  'city.campusIndex': 'Кампус индексі',
  'city.campusIndexSummary':
    'Авторлық қабаттары мен синтетикалық оқиғаларын қарау үшін ғимаратты таңдаңыз.',
  'city.buildingKicker': 'Ғимарат {index} / {total} · {kind}',
  'city.back': '← Кампус индексі',
  'city.backAria': 'Кампус индексіне оралу',
  'city.touchStat':
    'Көрінетін синтетикалық оқиғалардың {touching} / {visible} бөлігі осы ғимаратқа қатысады.',
  'city.openFloor': '{level} қабатын ашу',
  'city.openFloorAria':
    'Aster Tower ойдан шығарылған кеңсе моделінде {level} қабатын ашу. Тек сол қабат ашылады; City оқиғасы берілмейді.',
  'city.openFloorNote':
    'Кеңсе моделінде тек осы ойдан шығарылған қабат ашылады; City оқиғасы немесе телеметриясы берілмейді.',
  'city.floorsAria': '{name} ойдан шығарылған қабаттары',
  'city.floorRowAria': '{level}, {name}: {events}',
  'city.floorDetail': '{level} · {name} — осы қабатта {events}.',
  'city.jumpToFloor': 'Қабатқа өту',
  'city.groupsAria': '{name}: қабаттар топтары, барлығы {floors}',
  'city.groupAria': '{range}, {use}: {floors}, {events}.',
  'city.groupMeta': '{floors} · {events}',
  'city.eventAria':
    '{id}, {time}, {category}. {source} {sourceFloor} → {target} {targetFloor}. Авторлық синтетикалық логикалық байланыс. Осы байланысты бөлектеу үшін басыңыз.',
  'city.emptyFiltered': 'Авторлық оқиғалар жоқ: {category} · {window}.',
  'city.announce.selectionCleared': 'Таңдау алынды.',
  'city.announce.filters':
    '{category}, {window}. {total} синтетикалық оқиғаның {visible} көрсетілді.',
  'city.announce.reset':
    'Көрініс қалпына келтірілді. {total} синтетикалық оқиғаның {visible} көрсетілді.',
  'city.announce.backToIndex': 'Кампус индексі. Ғимарат таңдауы алынды.',
  'city.announce.selectionClearedIndex':
    'Ғимарат таңдауы алынды. Кампус индексі көрсетілді.',
  'city.announce.buildingSelected':
    '{name} таңдалды. Көрсетілген {visible} оқиғаның {events} осы ғимаратқа қатысады.',
  'city.announce.linkCleared': '{id} байланыс фокусы алынды.',
  'city.announce.linkSelected':
    '{id} таңдалды: {time} кезіндегі «{category}» оқиғасы, {source} → {target}. {target} инспекторда көрсетілді.',

  'city.kind.archive': 'Қалалық архив',
  'city.kind.signal': 'Байланыс',
  'city.kind.relay': 'Офлайн сақтау',
  'city.kind.grid': 'Коммуналдық желілер',
  'city.kind.clinic': 'Денсаулық сақтау',
  'city.kind.transit': 'Көлік паркі',
  'city.kind.permit': 'Қоғамдық қабылдау',
  'city.kind.aster': 'Кеңсе мұнарасы',
  'city.summary.archive': 'Ойдан шығарылған мұрағат қоймасы мен оқу залдары.',
  'city.summary.signal': 'Ойдан шығарылған диспетчерлік және ретрансляция бөлмелері.',
  'city.summary.relay': 'Ойдан шығарылған қойма және тиеу алаңы.',
  'city.summary.grid': 'Ойдан шығарылған қондырғы, ажыратқыш бөлмесі және басқару галереясы.',
  'city.summary.clinic': 'Ойдан шығарылған емхана, дәріхана және палаталар.',
  'city.summary.transit': 'Ойдан шығарылған көлік залы және диспетчерлік мезонин.',
  'city.summary.permit': 'Ойдан шығарылған қоғамдық зал, терезелер және тыңдау залы.',
  'city.summary.aster':
    'Ойдан шығарылған 40 қабатты кеңсе мұнарасы; белгілер авторлық модель бойынша, биіктігі картада қысылған.',

  'city.floor.archive.L01': 'Қабылдау үстелі',
  'city.floor.archive.L02': 'Жазбалар қоймасы',
  'city.floor.archive.L03': 'Жазбалар қоймасы',
  'city.floor.archive.L04': 'Индекс бөлмесі',
  'city.floor.archive.L05': 'Оқу залы',
  'city.floor.signal.L01': 'Жабдық бөлімі',
  'city.floor.signal.L02': 'Ретрансляция бөлмесі',
  'city.floor.signal.L03': 'Диспетчерлік пульт',
  'city.floor.relay.L01': 'Тиеу алаңы',
  'city.floor.relay.L02': 'Қойма',
  'city.floor.grid.L01': 'Қондырғы залы',
  'city.floor.grid.L02': 'Ажыратқыш бөлмесі',
  'city.floor.grid.L03': 'Басқару галереясы',
  'city.floor.clinic.L01': 'Дәріхана',
  'city.floor.clinic.L02': 'Емхана',
  'city.floor.clinic.L03': 'Палата',
  'city.floor.clinic.L04': 'Палата',
  'city.floor.transit.L01': 'Көлік залы',
  'city.floor.transit.L02': 'Диспетчерлік мезонин',
  'city.floor.permit.L01': 'Қоғамдық зал',
  'city.floor.permit.L02': 'Қызмет терезелері',
  'city.floor.permit.L03': 'Тыңдау залы',

  'city.note.SIM-001': 'Ойдан шығарылған қоймадан архив индексіне авторлық каталог сауалнамасы.',
  'city.note.SIM-002': 'Екі ойдан шығарылған қоғамдық терезе арасындағы синтетикалық кіру жазбасы.',
  'city.note.SIM-003': 'Архив индексінен қоймаға жіберілген авторлық каталог бумасы.',
  'city.note.SIM-004': 'Коммуналдық желілер мен диспетчерлік арасындағы синтетикалық күй сауалнамасы.',
  'city.note.SIM-005': 'Ажыратқыш бөлмесінен палатаға тіркелген ойдан шығарылған салқындату тексерісінің үзілісі.',
  'city.note.SIM-006': 'Қондырғы залында тіркелген синтетикалық көлік паркінің кіруі.',
  'city.note.SIM-007': 'Жазбалар қоймасына көшірілген авторлық палата жабдықтау тізімі.',
  'city.note.SIM-008': 'Көлік залынан белгіленген ойдан шығарылған қызмет терезесінің іркілісі.',
  'city.note.SIM-009': 'Тыңдау залының көшірмесіне бекітілген авторлық сақтау жалаушасы.',
  'city.note.SIM-010': 'Диспетчерліктен қоймаға синтетикалық каталог сауалнамасы.',
  'city.note.SIM-011': 'Жазбалар қоймасында тіркелген ойдан шығарылған дәріхана кіруі.',
  'city.note.SIM-012': 'Мезонинге жіберілген авторлық диспетчерлік манифест.',
  'city.note.SIM-013': 'Қоймада тіркелген ойдан шығарылған қуат тексерісінің үзілісі.',
  'city.note.SIM-014': 'Қоймадан жазбаларға авторлық сақтық көшірме жалаушасы.',
  'city.note.SIM-015': 'Қойма мен қоғамдық зал арасында қойылған ойдан шығарылған сақтау тоқтатымы.',
  'city.note.SIM-016': 'Емханадан диспетчерлікке ойдан шығарылған курьер тізімінің жалаушасы.',
  'city.note.SIM-017': 'Жазбалардан ажыратқыш бөлмесіне синтетикалық каталог сауалнамасы.',
  'city.note.SIM-018': 'Тыңдау залында тіркелген синтетикалық оқу залының кіруі.',
  'city.note.SIM-019': 'Қоғамдық залдан диспетчерлікке жіберілген авторлық рұқсаттар бумасы.',
  'city.note.SIM-020': 'Басқару галереясына белгіленген ойдан шығарылған жабдық бөлімінің үнсіздігі.',
  'city.note.SIM-021': 'Ойдан шығарылған мұнарадан архивке авторлық операциялық индекс бумасы.',
  'city.note.SIM-022': 'Диспетчерліктен ойдан шығарылған мұнараға синтетикалық аспан холлы сауалнамасы.',
  'city.note.SIM-023':
    'Мұнараның операциялық қабатынан басқару галереясына белгіленген ойдан шығарылған қуат тексерісінің үзілісі.',
};

export const CITY_MESSAGES: Readonly<Record<Locale, Record<CityMessageKey, Message>>> = {
  en: cityEn,
  ru: cityRu,
  kk: cityKk,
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

/** City-local message lookup with EN fallback; `{placeholders}` are Intl-formatted numbers. */
export function cityT(
  key: CityMessageKey,
  params?: MessageParams,
  locale: Locale = getLocale(),
): string {
  const active: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  const message = CITY_MESSAGES[active][key] ?? cityEn[key];
  if (!isPlural(message)) return interpolate(message, params, active);
  const count = countOf(params);
  const form =
    count === null
      ? message.other
      : message[new Intl.PluralRules(active).select(count) as PluralCategory] ?? message.other;
  return interpolate(form, params, active);
}

const CATEGORY_KEYS: Record<CityCategoryId, CityMessageKey> = {
  probe: 'city.category.probe',
  access: 'city.category.access',
  transfer: 'city.category.transfer',
  disruption: 'city.category.disruption',
  policy: 'city.category.policy',
};

export function cityCategoryLabel(id: CityCategoryId, locale: Locale = getLocale()): string {
  const key = CATEGORY_KEYS[id];
  return key ? cityT(key, undefined, locale) : id;
}

export function cityAllCategoriesLabel(locale: Locale = getLocale()): string {
  return cityT('city.all', undefined, locale);
}

const WINDOW_LABEL_KEYS: Record<CityTimeWindowId, CityMessageKey> = {
  all: 'city.window.all',
  evening: 'city.window.evening',
  late: 'city.window.late',
  dawn: 'city.window.dawn',
};

const WINDOW_ARIA_KEYS: Record<CityTimeWindowId, CityMessageKey> = {
  all: 'city.window.allAria',
  evening: 'city.window.eveningAria',
  late: 'city.window.lateAria',
  dawn: 'city.window.dawnAria',
};

export function cityWindowLabel(id: CityTimeWindowId, locale: Locale = getLocale()): string {
  const key = WINDOW_LABEL_KEYS[id];
  return key ? cityT(key, undefined, locale) : id;
}

export function cityWindowAriaLabel(id: CityTimeWindowId, locale: Locale = getLocale()): string {
  const key = WINDOW_ARIA_KEYS[id];
  return key ? cityT(key, undefined, locale) : id;
}

export function cityBuildingKind(id: CityBuildingId, fallback: string, locale: Locale = getLocale()): string {
  const key = `city.kind.${id}` as CityMessageKey;
  return key in cityEn ? cityT(key, undefined, locale) : fallback;
}

export function cityBuildingSummary(id: CityBuildingId, fallback: string, locale: Locale = getLocale()): string {
  const key = `city.summary.${id}` as CityMessageKey;
  return key in cityEn ? cityT(key, undefined, locale) : fallback;
}

/** Aster's canonical office-model floor names stay raw identifiers; other authored uses localize. */
export function cityFloorPresentationName(
  buildingId: CityBuildingId,
  level: string,
  fallback: string,
  locale: Locale = getLocale(),
): string {
  if (buildingId === 'aster') return fallback;
  const key = `city.floor.${buildingId}.${level}` as CityMessageKey;
  return key in cityEn ? cityT(key, undefined, locale) : fallback;
}

/** Known authored notes are presented in the active locale; unknown ids keep the raw note. */
export function cityEventNote(id: string, fallback: string, locale: Locale = getLocale()): string {
  const key = `city.note.${id}` as CityMessageKey;
  return key in cityEn ? cityT(key, undefined, locale) : fallback;
}
