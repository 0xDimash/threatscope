/**
 * Isolated EN/RU/KK copy for the optional product Guide and its guided micro-demos.
 *
 * Kept separate from the shared shell dictionaries so the Guide can be localized and reviewed
 * without editing `frontend/src/i18n/en|ru|kk.ts`. Plain text only; render with `textContent`
 * (or escape before inserting into generated SVG markup). Keys, placeholders and shapes must
 * match across all three locales (`guideMessages.test.ts` enforces parity).
 */
import { getLocale, type Locale } from '../i18n';

export type GuideParams = Record<string, string | number>;

export const guideEn = {
  // ----- product guide: chrome, status and headings -----
  'pg.trigger': 'Guide',
  'pg.triggerOpenAria': 'Open investigation guide',
  'pg.triggerCloseAria': 'Close investigation guide',
  'pg.closeAria': 'Close investigation guide',
  'pg.eyebrow': 'Optional help · first run',
  'pg.title': 'Guided investigation',
  'pg.lead':
    'Illustrative steps first; expand Full guide for details, caveats and links. Nothing runs until you click — nothing is saved, sent or AI-generated.',
  'pg.detailsTitle': 'Full guide — expand for details and links',
  'pg.demoLoading': 'Loading visual steps…',
  'pg.demoStartError': 'Visual steps could not start — the full guide below still works.',
  'pg.demoLoadError': 'Visual steps could not load — the full guide below still works.',

  // ----- detailed disclosures -----
  'pg.office.title': 'Synthetic office',
  'pg.office.model':
    'Open the office and choose a model: Aster Tower or Meridian House. Use the elevator-style floor bar above the scene (Overview, previous/next, direct floor) or the View tree, then click a floor, room or device. Selected target names what you picked.',
  'pg.office.fallback':
    'Use the 3D / Floor plan switch. If WebGL is unavailable or 3D fails, the floor plan opens without WebGL and keeps the same fictional model, selection and synthetic event fixture. It is not a real facility layout; cross-floor continuation is text only and no causal route is inferred.',
  'pg.office.fixture':
    'Synthetic fixtures only — not live telemetry, backend data or real facility evidence.',
  'pg.office.link': 'Open synthetic office',
  'pg.office.events':
    'Synthetic events: select one explicit event to highlight its illustrative modeled path. Paths are illustrative, not actual evidence or observed traffic; Clear evidence removes the highlight.',

  'pg.map.title': 'Room network map search',
  'pg.map.body':
    'In a Room, open Map and use Search devices on already-loaded device names and types only — not raw IDs, IP addresses or tags. Selecting a result reveals it on the active Physical or Logical layer; Clear removes the query without changing your selection. Search makes no additional requests.',

  'pg.replay.title': 'Recorded Demo replay',
  'pg.replay.body':
    'Open the built-in room in recorded Demo replay. Use play/pause, speed and scrub, plus the Events severity filters. Add {at} for a relative paused deep link: {deepLink} opens paused at 32 s.',
  'pg.replay.note':
    'Demo plays the bundled 39-event fixture offline — not live traffic, and replay events are not stored. Time windows (5m, 15m, 1h or 24h) belong to History and query the backend, not Demo.',
  'pg.replay.linkRecorded': 'Open recorded room replay',
  'pg.replay.linkPaused': 'Open paused at 32 s',

  'pg.logs.title': 'Local log preview',
  'pg.logs.body':
    'In Logs, choose Load synthetic sample (demo), or pick a local log file: Normalized contract JSON, Suricata eve.json, Zeek notice.log TSV or Syslog RFC 5424.',
  'pg.logs.note':
    'Previewed in browser memory only: nothing is sent or uploaded, records are not saved, and the scene and risk scores stay unchanged. Asset matching uses only the inventory already loaded in this session (open a Room first); opening Logs makes no backend request. Preview records are not live risk or confirmed detections.',
  'pg.logs.export':
    'Filter by the visible normalized event type, severity, format or match, and use Previous/Next above or below the records. Download redacted summary (JSON) saves fixed counts-only aggregates for all unique records to {filename}, regardless of filters or page — no raw records, hosts, filenames or times — but counts may still be sensitive; decide before sharing.',
  'pg.logs.link': 'Open local log preview',

  'pg.ai.title': 'External AI & MCP',
  'pg.ai.body':
    'Open the AI workspace for read-only setup guidance. It cannot start the local MCP server or call AI. Use an external client on this computer with the loopback API and changes off.',
  'pg.ai.note':
    'Keep write tools disabled. An external AI client may have independent pricing and data policies regardless of optional backend analysis, and data it reads can leave this computer. Optional backend analysis only controls calls made by the local backend. Recorded replay events are not stored, so MCP lookups cannot find them.',
  'pg.ai.link': 'Open AI & MCP guide',

  'pg.figures.title': 'Figures & exports',
  'pg.figures.floor':
    'For a synthetic office figure, open Building → Floor plan, choose a floor or room and press Download floor SVG. The local white vector uses fictional model geometry, generic device symbols and only a validated illustrative fixture projection, not real plans or telemetry.',
  'pg.figures.timeline':
    'Safe diploma vector: open bundled Demo, pause at the moment you want, then Settings → Figures → Synthetic timeline SVG. It appears only while the exact bundled Demo is loaded and saves {filename}: a standalone white vector with full 39-event fixture data, relative times only, and timeline filters not applied.',
  'pg.figures.note':
    'Other current-room exports (Scene PNG, Scene + HUD PNG, State JSON, and on-screen Timeline SVG only if shown) are not redacted and may contain room identifiers, device names, backend state and visible events — take care. State JSON asks for confirmation first and may call read-only {api} (plus selected asset risk); Cancel makes no request. Only Synthetic timeline SVG is standalone Demo fixture data.',

  'pg.recovery.title': 'Provenance, empty & offline recovery',
  'pg.recovery.provenance.term': 'Provenance',
  'pg.recovery.provenance.def':
    'Office = synthetic fixtures. Room Demo = recorded replay. Logs = local browser preview. AI page = local guide, no connection. None is live evidence.',
  'pg.recovery.empty.term': 'Empty lists',
  'pg.recovery.empty.def':
    'History window empty: choose a longer window or Demo. Events filtered out: turn a severity back on or use Show all severities. Log filters hide rows: Clear filters. Empty office: the building module did not provide floors or events in this build.',
  'pg.recovery.graphics.term': '3D recovery',
  'pg.recovery.graphics.def':
    'If 3D graphics are interrupted, Room and Building pause and wait to restore. Room pauses any replay and resumes the same scene; Building preserves the same floor, camera and selected evidence and offers Open floor plan. If graphics do not return (about 8 s), use the floor plan (no WebGL), Reload or Back to workspace.',
  'pg.recovery.offline.term': 'Offline',
  'pg.recovery.offline.def':
    'Office, Logs, the AI guide and recorded Demo still play offline; Live and History need the backend. If History errors, stay on Demo or restore the local backend and retry.',
  'pg.recovery.rule.term': 'Rule of thumb',
  'pg.recovery.rule.def':
    'Read provenance before acting: synthetic or previewed records are never confirmed evidence.',

  // ----- guided micro-demo: chrome and accessibility -----
  'gd.rootAria': 'Guided micro-demo',
  'gd.eyebrow': 'Guided micro-demo',
  'gd.tabsAria': 'Micro-demo topics',
  'gd.play': 'Play',
  'gd.pause': 'Pause',
  'gd.previous': 'Previous',
  'gd.next': 'Next',
  'gd.restart': 'Restart',
  'gd.previousAria': 'Previous step',
  'gd.nextAria': 'Next step',
  'gd.restartAria': 'Restart guided preview',
  'gd.playAria': 'Play guided preview',
  'gd.pauseAria': 'Pause guided preview',
  'gd.stepCount': 'Step {step} of {total}',
  'gd.stepPrefix': 'Step {step} of {total}: ',
  'gd.stageAria': '{badge} preview, step {step} of {total}: {visual}',
  'gd.badge.illustrative': 'Illustrative',
  'gd.badge.concept': 'Concept only',

  // ----- guided micro-demo: topics, notes, links and steps -----
  'gd.topic.workspace': 'Workspace',
  'gd.topic.workspace.note': 'Example only — your rooms keep their own names.',
  'gd.topic.workspace.link': 'Open workspace',
  'gd.topic.workspace.step1.caption': 'Workspace lists your rooms and saved layouts.',
  'gd.topic.workspace.step1.visual':
    'A room list with Built-in room and Room B beside an empty preview pane.',
  'gd.topic.workspace.step2.caption': 'Select a room row to open it.',
  'gd.topic.workspace.step2.visual':
    'A pointer selects Built-in room; the row is highlighted and the room opens in the preview pane.',
  'gd.topic.workspace.step3.caption': 'Choose New space to add your own room.',
  'gd.topic.workspace.step3.visual':
    'A pointer clicks New space and a new room row appears in the list.',

  'gd.topic.building': 'Building',
  'gd.topic.building.note': 'Synthetic office — fictional tower, not a real facility.',
  'gd.topic.building.link': 'Open synthetic office',
  'gd.topic.building.step1.caption': 'Open Building to view the fictional office tower.',
  'gd.topic.building.step1.visual':
    'A fictional tower with illustrative floors beside an empty floor bar and floor view.',
  'gd.topic.building.step2.caption': 'Pick a floor in the floor bar above the scene.',
  'gd.topic.building.step2.visual':
    'A pointer picks Floor 2; the Floor 2 button and the second tower floor are highlighted.',
  'gd.topic.building.step3.caption': 'Click a room on that floor to inspect it.',
  'gd.topic.building.step3.visual':
    'A pointer selects Room 2A; the selected readout names Floor 2 and Room 2A.',

  'gd.topic.city': 'City',
  'gd.topic.city.note':
    'Concept only — the city route is not integrated in this build, so there is no link.',
  'gd.topic.city.step1.caption':
    'Concept: the city view maps sites as buildings and events as links.',
  'gd.topic.city.step1.visual':
    'Three sites drawn as buildings with dashed event links between them.',
  'gd.topic.city.step2.caption':
    'Concept: selecting a link would highlight that event and both sites.',
  'gd.topic.city.step2.visual':
    'A pointer selects the dashed link between Site A and Site B; the link and both sites highlight.',
  'gd.topic.city.step3.caption':
    'Concept: a readout would name the event link and both endpoints.',
  'gd.topic.city.step3.visual':
    'A selected-link readout names Site A and Site B while their link stays highlighted.',

  'gd.topic.logs': 'Logs',
  'gd.topic.logs.note':
    'Example only — synthetic preview in browser memory; nothing is sent or saved.',
  'gd.topic.logs.link': 'Open local log preview',
  'gd.topic.logs.step1.caption':
    'Open Logs and choose the synthetic sample or a local file.',
  'gd.topic.logs.step1.visual':
    'A pointer clicks Load sample beside an empty local preview pane.',
  'gd.topic.logs.step2.caption':
    'Preview rows in browser memory; filter by type or severity.',
  'gd.topic.logs.step2.visual':
    'Three preview rows appear and a pointer selects the severity filter.',
  'gd.topic.logs.step3.caption':
    'Nothing uploads; the scene and risk scores stay unchanged.',
  'gd.topic.logs.step3.visual':
    'The preview is marked local only and a lock bar says nothing is uploaded.',

  'gd.topic.replay': 'Replay',
  'gd.topic.replay.note': 'Example only — bundled recorded fixture, not live traffic.',
  'gd.topic.replay.link': 'Open paused at 32 s',
  'gd.topic.replay.step1.caption': 'Open the recorded Demo in the built-in room.',
  'gd.topic.replay.step1.visual':
    'A pointer selects Demo in the replay mode bar beside a simulated-demo badge.',
  'gd.topic.replay.step2.caption': 'Press Play or Pause to step through its events.',
  'gd.topic.replay.step2.visual':
    'Play is active; the playhead moves along the recorded timeline to 00:12.',
  'gd.topic.replay.step3.caption':
    'Drag the scrub bar to any point, for example 32 s.',
  'gd.topic.replay.step3.visual':
    'A pointer drags the scrub handle to 32 s and the time label reads 00:32 / 00:59.',

  // ----- guided micro-demo: SVG illustration labels (UI copy only) -----
  'gd.svg.workspace': 'Workspace',
  'gd.svg.newSpace': 'New space',
  'gd.svg.builtInRoom': 'Built-in room',
  'gd.svg.roomB': 'Room B',
  'gd.svg.roomView': 'ROOM VIEW',
  'gd.svg.selectRoom': 'Select a room',
  'gd.svg.roomOpen': 'Room open',
  'gd.svg.newRoom': 'New room',
  'gd.svg.fictionalTower': 'FICTIONAL TOWER',
  'gd.svg.floorBar': 'FLOOR BAR',
  'gd.svg.pickFloor': 'Pick a floor',
  'gd.svg.floorView': 'Floor view',
  'gd.svg.floor2': 'Floor 2',
  'gd.svg.selectedFloor2': 'Selected: Floor 2',
  'gd.svg.selectedFloorRoom': 'Selected: Floor 2 · Room 2A',
  'gd.svg.floorTag4': '4F',
  'gd.svg.floorTag3': '3F',
  'gd.svg.floorTag2': '2F',
  'gd.svg.floorTag1': '1F',
  'gd.svg.siteA': 'Site A',
  'gd.svg.siteB': 'Site B',
  'gd.svg.siteC': 'Site C',
  'gd.svg.selectedLink': 'Selected link · {siteA} → {siteB}',
  'gd.svg.conceptOnly': 'CONCEPT ONLY',
  'gd.svg.conceptPreview': 'CONCEPT PREVIEW — NOT IN THIS BUILD',
  'gd.svg.logs': 'Logs',
  'gd.svg.loadSample': 'Load sample',
  'gd.svg.orChooseFile': 'or choose a local file',
  'gd.svg.preview': 'PREVIEW',
  'gd.svg.localLabel': 'LOCAL',
  'gd.svg.previewHere': 'Preview appears here',
  'gd.svg.type': 'type',
  'gd.svg.severity': 'severity',
  'gd.svg.match': 'match',
  'gd.svg.localOnly': 'Local only',
  'gd.svg.browserMemory': 'Browser memory',
  'gd.svg.nothingUploaded':
    'Nothing uploaded · scene and risk scores unchanged',
  'gd.svg.live': 'Live',
  'gd.svg.demo': 'Demo',
  'gd.svg.history': 'History',
  'gd.svg.simulatedDemo': 'SIMULATED DEMO',
  'gd.svg.pausedAt': 'paused at 32 s',
  'gd.svg.seconds32': '32 s',
} as const satisfies Record<string, string>;

export type GuideMessageKey = keyof typeof guideEn;

export const guideRu: Record<GuideMessageKey, string> = {
  'pg.trigger': 'Руководство',
  'pg.triggerOpenAria': 'Открыть руководство по расследованию',
  'pg.triggerCloseAria': 'Закрыть руководство по расследованию',
  'pg.closeAria': 'Закрыть руководство по расследованию',
  'pg.eyebrow': 'Дополнительная справка · первый запуск',
  'pg.title': 'Пошаговое расследование',
  'pg.lead':
    'Сначала — иллюстративные шаги; раскройте «Полное руководство», чтобы увидеть подробности, оговорки и ссылки. Ничего не запускается без вашего клика — ничего не сохраняется, не отправляется и не генерируется ИИ.',
  'pg.detailsTitle': 'Полное руководство — раскройте для подробностей и ссылок',
  'pg.demoLoading': 'Загрузка визуальных шагов…',
  'pg.demoStartError':
    'Не удалось запустить визуальные шаги — полное руководство ниже всё равно работает.',
  'pg.demoLoadError':
    'Не удалось загрузить визуальные шаги — полное руководство ниже всё равно работает.',

  'pg.office.title': 'Синтетический офис',
  'pg.office.model':
    'Откройте офис и выберите модель: Aster Tower или Meridian House. Используйте панель этажей в стиле лифта над сценой (Обзор, назад/вперёд, прямой выбор этажа) или дерево видов, затем нажмите на этаж, комнату или устройство. Выбранная цель показывает, что вы выбрали.',
  'pg.office.fallback':
    'Используйте переключатель «3D / План этажа». Если WebGL недоступен или 3D не запускается, план этажа открывается без WebGL и сохраняет ту же вымышленную модель, выбранный объект и синтетическую фикстуру событий. Это не реальная планировка объекта; переход между этажами показывается только текстом, и причинно-следственный маршрут не выводится.',
  'pg.office.fixture':
    'Только синтетические фикстуры — не живая телеметрия, не данные бэкенда и не доказательства реального объекта.',
  'pg.office.link': 'Открыть синтетический офис',
  'pg.office.events':
    'Синтетические события: выберите одно явное событие, чтобы подсветить его иллюстративный смоделированный путь. Пути иллюстративны и не являются реальными доказательствами или наблюдаемым трафиком; «Очистить доказательства» убирает подсветку.',

  'pg.map.title': 'Поиск на карте сети комнаты',
  'pg.map.body':
    'В комнате откройте «Карту» и используйте «Поиск устройств» только по уже загруженным названиям и типам устройств — не по сырым ID, IP-адресам или тегам. Выбор результата показывает устройство на активном физическом или логическом слое; «Очистить» сбрасывает запрос, не меняя выбранное устройство. Поиск не делает дополнительных запросов.',

  'pg.replay.title': 'Воспроизведение записанного Demo',
  'pg.replay.body':
    'Откройте встроенную комнату в записанном Demo-воспроизведении. Используйте воспроизведение/паузу, скорость и перемотку, а также фильтры важности в «Событиях». Добавьте {at} для относительной ссылки с паузой: {deepLink} открывает запись на паузе на 32 с.',
  'pg.replay.note':
    'Demo воспроизводит встроенную фикстуру из 39 событий офлайн — это не живой трафик, а события повтора не сохраняются. Временные окна (5m, 15m, 1h или 24h) относятся к «Истории» и запрашивают бэкенд, а не Demo.',
  'pg.replay.linkRecorded': 'Открыть запись комнаты',
  'pg.replay.linkPaused': 'Открыть на паузе на 32 с',

  'pg.logs.title': 'Локальный предпросмотр журналов',
  'pg.logs.body':
    'В разделе «Журналы» выберите «Загрузить синтетический образец (демо)» или локальный файл журнала: нормализованный JSON контракта, Suricata eve.json, Zeek notice.log TSV или Syslog RFC 5424.',
  'pg.logs.note':
    'Предпросмотр только в памяти браузера: ничего не отправляется и не загружается, записи не сохраняются, сцена и оценки риска не меняются. Сопоставление активов использует только инвентарь, уже загруженный в этой сессии (сначала откройте комнату); открытие «Журналов» не делает запрос к бэкенду. Записи предпросмотра — не живой риск и не подтверждённые обнаружения.',
  'pg.logs.export':
    'Фильтруйте по видимым нормализованным типу события, важности, формату или совпадению и используйте «Назад/Вперёд» над или под записями. «Скачать обезличенную сводку (JSON)» сохраняет фиксированные агрегаты только счётчиков по всем уникальным записям в {filename}, независимо от фильтров и страницы — без сырых записей, хостов, имён файлов и времени — но счётчики всё ещё могут быть чувствительны; решите до публикации.',
  'pg.logs.link': 'Открыть локальный предпросмотр журналов',

  'pg.ai.title': 'Внешние ИИ и MCP',
  'pg.ai.body':
    'Откройте ИИ-пространство для руководства по настройке только для чтения. Оно не может запустить локальный MCP-сервер или вызвать ИИ. Используйте внешний клиент на этом компьютере с loopback API и отключёнными изменениями.',
  'pg.ai.note':
    'Держите инструменты записи отключёнными. У внешнего ИИ-клиента могут быть собственные цены и политики данных независимо от необязательного анализа бэкенда, а прочитанные им данные могут покинуть этот компьютер. Необязательный анализ бэкенда управляет только вызовами из локального бэкенда. События записанного повтора не сохраняются, поэтому поиск через MCP их не найдёт.',
  'pg.ai.link': 'Открыть руководство по ИИ и MCP',

  'pg.figures.title': 'Иллюстрации и экспорт',
  'pg.figures.floor':
    'Для синтетической иллюстрации офиса откройте «Здание → План этажа», выберите этаж или комнату и нажмите «Скачать SVG плана этажа». Локальный белый вектор использует геометрию вымышленной модели, обобщённые символы устройств и только проверенную иллюстративную проекцию фикстуры — не реальные планы и не телеметрию.',
  'pg.figures.timeline':
    'Безопасный дипломный вектор: откройте встроенный Demo, поставьте паузу в нужный момент, затем «Настройки → Иллюстрации → Синтетическая временная шкала SVG». Он появляется только пока загружен именно встроенный Demo, и сохраняет {filename}: автономный белый вектор с полными данными фикстуры из 39 событий, только относительными временами и без применения фильтров временной шкалы.',
  'pg.figures.note':
    'Остальные экспорты текущей комнаты (PNG сцены, PNG сцены с HUD, JSON состояния и SVG временной шкалы на экране, если показан) не обезличены и могут содержать идентификаторы комнаты, имена устройств, состояние бэкенда и видимые события — будьте осторожны. Для JSON состояния сначала запрашивается подтверждение, и он может вызвать read-only {api} (плюс риск выбранного актива); «Отмена» не делает запрос. Только синтетическая временная шкала SVG является автономными данными фикстуры Demo.',

  'pg.recovery.title': 'Источники данных, пустые списки и офлайн-восстановление',
  'pg.recovery.provenance.term': 'Источники данных',
  'pg.recovery.provenance.def':
    'Офис = синтетические фикстуры. Demo комнаты = записанный повтор. Журналы = локальный предпросмотр в браузере. Страница ИИ = локальное руководство без подключения. Ничто из этого не является живыми доказательствами.',
  'pg.recovery.empty.term': 'Пустые списки',
  'pg.recovery.empty.def':
    'Пустое окно истории: выберите окно длиннее или Demo. События скрыты фильтрами: включите важность обратно или используйте «Показать все важности». Фильтры журналов скрывают строки: «Сбросить фильтры». Пустой офис: модуль здания не предоставил этажи или события в этой сборке.',
  'pg.recovery.graphics.term': 'Восстановление 3D',
  'pg.recovery.graphics.def':
    'Если 3D-графика прервана, комната и здание ставятся на паузу и ждут восстановления. Комната приостанавливает любой повтор и возобновляет ту же сцену; здание сохраняет тот же этаж, камеру и выбранные доказательства и предлагает «Открыть план этажа». Если графика не возвращается (около 8 с), используйте план этажа (без WebGL), «Перезагрузить» или «Назад в рабочее пространство».',
  'pg.recovery.offline.term': 'Офлайн',
  'pg.recovery.offline.def':
    'Офис, журналы, руководство ИИ и записанный Demo по-прежнему работают офлайн; Live и «История» требуют бэкенд. Если «История» выдаёт ошибку, оставайтесь на Demo или восстановите локальный бэкенд и повторите попытку.',
  'pg.recovery.rule.term': 'Короткое правило',
  'pg.recovery.rule.def':
    'Читайте источники данных перед действиями: синтетические или предпросмотренные записи никогда не являются подтверждёнными доказательствами.',

  'gd.rootAria': 'Наглядное мини-демо',
  'gd.eyebrow': 'Наглядное мини-демо',
  'gd.tabsAria': 'Темы мини-демо',
  'gd.play': 'Воспроизвести',
  'gd.pause': 'Пауза',
  'gd.previous': 'Назад',
  'gd.next': 'Вперёд',
  'gd.restart': 'Заново',
  'gd.previousAria': 'Предыдущий шаг',
  'gd.nextAria': 'Следующий шаг',
  'gd.restartAria': 'Запустить просмотр заново',
  'gd.playAria': 'Воспроизвести просмотр',
  'gd.pauseAria': 'Приостановить просмотр',
  'gd.stepCount': 'Шаг {step} из {total}',
  'gd.stepPrefix': 'Шаг {step} из {total}: ',
  'gd.stageAria': 'Просмотр «{badge}», шаг {step} из {total}: {visual}',
  'gd.badge.illustrative': 'Иллюстрация',
  'gd.badge.concept': 'Только концепция',

  'gd.topic.workspace': 'Рабочее пространство',
  'gd.topic.workspace.note': 'Только пример — ваши комнаты сохраняют собственные названия.',
  'gd.topic.workspace.link': 'Открыть рабочее пространство',
  'gd.topic.workspace.step1.caption':
    'В рабочем пространстве ваши комнаты и сохранённые компоновки.',
  'gd.topic.workspace.step1.visual':
    'Список комнат с «Встроенной комнатой» и «Комнатой B» рядом с пустой областью предпросмотра.',
  'gd.topic.workspace.step2.caption': 'Выберите строку комнаты, чтобы открыть её.',
  'gd.topic.workspace.step2.visual':
    'Указатель выбирает «Встроенную комнату»; строка подсвечивается, и комната открывается в области предпросмотра.',
  'gd.topic.workspace.step3.caption':
    'Нажмите «Новое пространство», чтобы добавить свою комнату.',
  'gd.topic.workspace.step3.visual':
    'Указатель нажимает «Новое пространство», и в списке появляется новая строка комнаты.',

  'gd.topic.building': 'Здание',
  'gd.topic.building.note': 'Синтетический офис — вымышленная башня, не реальный объект.',
  'gd.topic.building.link': 'Открыть синтетический офис',
  'gd.topic.building.step1.caption':
    'Откройте «Здание», чтобы увидеть вымышленную офисную башню.',
  'gd.topic.building.step1.visual':
    'Вымышленная башня с иллюстративными этажами рядом с пустой панелью этажей и видом этажа.',
  'gd.topic.building.step2.caption':
    'Выберите этаж на панели этажей рядом со сценой.',
  'gd.topic.building.step2.visual':
    'Указатель выбирает этаж 2; кнопка «Этаж 2» и второй этаж башни подсвечиваются.',
  'gd.topic.building.step3.caption':
    'Нажмите на комнату на этом этаже, чтобы осмотреть её.',
  'gd.topic.building.step3.visual':
    'Указатель выбирает комнату 2A; в строке выбора указаны этаж 2 и комната 2A.',

  'gd.topic.city': 'Город',
  'gd.topic.city.note':
    'Только концепция — маршрут города не интегрирован в эту сборку, поэтому ссылки нет.',
  'gd.topic.city.step1.caption':
    'Концепция: городской вид показывает объекты как здания, а события — как связи.',
  'gd.topic.city.step1.visual':
    'Три объекта в виде зданий с пунктирными связями событий между ними.',
  'gd.topic.city.step2.caption':
    'Концепция: выбор связи подсветил бы это событие и оба объекта.',
  'gd.topic.city.step2.visual':
    'Указатель выбирает пунктирную связь между объектами A и B; связь и оба объекта подсвечиваются.',
  'gd.topic.city.step3.caption':
    'Концепция: строка выбора назвала бы связь события и оба её конца.',
  'gd.topic.city.step3.visual':
    'Строка выбранной связи называет объекты A и B, пока их связь остаётся подсвеченной.',

  'gd.topic.logs': 'Журналы',
  'gd.topic.logs.note':
    'Только пример — синтетический предпросмотр в памяти браузера; ничего не отправляется и не сохраняется.',
  'gd.topic.logs.link': 'Открыть локальный предпросмотр журналов',
  'gd.topic.logs.step1.caption':
    'Откройте «Журналы» и выберите синтетический образец или локальный файл.',
  'gd.topic.logs.step1.visual':
    'Указатель нажимает «Загрузить образец» рядом с пустой областью локального предпросмотра.',
  'gd.topic.logs.step2.caption':
    'Строки предпросмотра в памяти браузера; фильтруйте по типу или важности.',
  'gd.topic.logs.step2.visual':
    'Появляются три строки предпросмотра, и указатель выбирает фильтр важности.',
  'gd.topic.logs.step3.caption':
    'Ничего не загружается; сцена и оценки риска остаются прежними.',
  'gd.topic.logs.step3.visual':
    'Предпросмотр помечен «Только локально», а панель с замком сообщает, что ничего не загружается.',

  'gd.topic.replay': 'Повтор',
  'gd.topic.replay.note':
    'Только пример — встроенная записанная фикстура, не живой трафик.',
  'gd.topic.replay.link': 'Открыть на паузе на 32 с',
  'gd.topic.replay.step1.caption':
    'Откройте записанный Demo во встроенной комнате.',
  'gd.topic.replay.step1.visual':
    'Указатель выбирает Demo на панели режимов повтора рядом с меткой «Смоделированное демо».',
  'gd.topic.replay.step2.caption':
    'Нажимайте «Воспроизвести» или «Пауза», чтобы проходить его события.',
  'gd.topic.replay.step2.visual':
    'Воспроизведение активно; указатель воспроизведения движется по записанной шкале к 00:12.',
  'gd.topic.replay.step3.caption':
    'Перетащите ползунок перемотки в любую точку, например на 32 с.',
  'gd.topic.replay.step3.visual':
    'Указатель перетаскивает ползунок на 32 с, и метка времени показывает 00:32 / 00:59.',

  'gd.svg.workspace': 'Пространство',
  'gd.svg.newSpace': 'Новое',
  'gd.svg.builtInRoom': 'Встроенная комната',
  'gd.svg.roomB': 'Комната B',
  'gd.svg.roomView': 'ВИД КОМНАТЫ',
  'gd.svg.selectRoom': 'Выберите комнату',
  'gd.svg.roomOpen': 'Комната открыта',
  'gd.svg.newRoom': 'Новая комната',
  'gd.svg.fictionalTower': 'ВЫМЫШЛЕННАЯ БАШНЯ',
  'gd.svg.floorBar': 'ПАНЕЛЬ ЭТАЖЕЙ',
  'gd.svg.pickFloor': 'Выберите этаж',
  'gd.svg.floorView': 'Вид этажа',
  'gd.svg.floor2': 'Этаж 2',
  'gd.svg.selectedFloor2': 'Выбрано: этаж 2',
  'gd.svg.selectedFloorRoom': 'Выбрано: этаж 2 · комната 2A',
  'gd.svg.floorTag4': '4Э',
  'gd.svg.floorTag3': '3Э',
  'gd.svg.floorTag2': '2Э',
  'gd.svg.floorTag1': '1Э',
  'gd.svg.siteA': 'Объект A',
  'gd.svg.siteB': 'Объект B',
  'gd.svg.siteC': 'Объект C',
  'gd.svg.selectedLink': 'Связь · {siteA} → {siteB}',
  'gd.svg.conceptOnly': 'ТОЛЬКО КОНЦЕПЦИЯ',
  'gd.svg.conceptPreview': 'КОНЦЕПЦИЯ — НЕТ В ЭТОЙ СБОРКЕ',
  'gd.svg.logs': 'Журналы',
  'gd.svg.loadSample': 'Загрузить образец',
  'gd.svg.orChooseFile': 'или локальный файл',
  'gd.svg.preview': 'ПРОСМОТР',
  'gd.svg.localLabel': 'ЛОКАЛЬНО',
  'gd.svg.previewHere': 'Здесь появится предпросмотр',
  'gd.svg.type': 'тип',
  'gd.svg.severity': 'важность',
  'gd.svg.match': 'совпадение',
  'gd.svg.localOnly': 'Только локально',
  'gd.svg.browserMemory': 'Память браузера',
  'gd.svg.nothingUploaded':
    'Ничего не загружено · сцена и оценки риска не изменились',
  'gd.svg.live': 'Live',
  'gd.svg.demo': 'Demo',
  'gd.svg.history': 'История',
  'gd.svg.simulatedDemo': 'ДЕМО-СИМУЛЯЦИЯ',
  'gd.svg.pausedAt': 'пауза на 32 с',
  'gd.svg.seconds32': '32 с',
};

export const guideKk: Record<GuideMessageKey, string> = {
  'pg.trigger': 'Нұсқаулық',
  'pg.triggerOpenAria': 'Тергеу нұсқаулығын ашу',
  'pg.triggerCloseAria': 'Тергеу нұсқаулығын жабу',
  'pg.closeAria': 'Тергеу нұсқаулығын жабу',
  'pg.eyebrow': 'Қосымша көмек · алғашқы іске қосу',
  'pg.title': 'Қадамдық тергеу',
  'pg.lead':
    'Алдымен — иллюстративті қадамдар; толық нұсқаулықты ашып, мәліметтер, ескертулер мен сілтемелерді көріңіз. Сіз баспайынша ештеңе іске қосылмайды — ештеңе сақталмайды, жіберілмейді және AI арқылы жасалмайды.',
  'pg.detailsTitle': 'Толық нұсқаулық — мәліметтер мен сілтемелер үшін ашыңыз',
  'pg.demoLoading': 'Визуалды қадамдар жүктелуде…',
  'pg.demoStartError':
    'Визуалды қадамдарды іске қосу мүмкін болмады — төмендегі толық нұсқаулық бәрібір жұмыс істейді.',
  'pg.demoLoadError':
    'Визуалды қадамдарды жүктеу мүмкін болмады — төмендегі толық нұсқаулық бәрібір жұмыс істейді.',

  'pg.office.title': 'Синтетикалық кеңсе',
  'pg.office.model':
    'Кеңсені ашып, модельді таңдаңыз: Aster Tower немесе Meridian House. Сахна үстіндегі лифт тәрізді қабат тақтасын (Шолу, алдыңғы/келесі, қабатты тікелей таңдау) немесе көріністер ағашын пайдаланып, қабатты, бөлмені немесе құрылғыны басыңыз. Таңдалған нысана таңдауыңызды көрсетеді.',
  'pg.office.fallback':
    '«3D / Қабат жоспары» ауыстырғышын пайдаланыңыз. Егер WebGL қолжетімсіз болса немесе 3D іске қосылмаса, қабат жоспары WebGL-сыз ашылады және сол ойдан шығарылған модельді, таңдауды және синтетикалық оқиға фикстурасын сақтайды. Бұл нақты нысан жоспары емес; қабаттар аралық жалғасу тек мәтінмен беріледі және себептік байланыс бағыты қорытылмайды.',
  'pg.office.fixture':
    'Тек синтетикалық фикстуралар — тікелей телеметрия, бэкенд деректері немесе нақты нысан дәлелдері емес.',
  'pg.office.link': 'Синтетикалық кеңсені ашу',
  'pg.office.events':
    'Синтетикалық оқиғалар: иллюстративті модельденген жолын ерекшелеу үшін бір нақты оқиғаны таңдаңыз. Жолдар иллюстративті болып табылады және нақты дәлел немесе бақыланған трафик емес; «Дәлелдерді тазалау» ерекшелеуді алып тастайды.',

  'pg.map.title': 'Бөлме желі картасынан іздеу',
  'pg.map.body':
    'Бөлмеде «Картаны» ашып, «Құрылғыларды іздеуді» тек жүктелген құрылғы атаулары мен түрлері бойынша пайдаланыңыз — шикі ID, IP мекенжайлар немесе тегтер бойынша емес. Нәтижені таңдау оны белсенді физикалық немесе логикалық қабатта көрсетеді; «Тазалау» таңдауыңызды өзгертпей сұрауды алып тастайды. Іздеу қосымша сұрау жасамайды.',

  'pg.replay.title': 'Жазылған Demo қайталауы',
  'pg.replay.body':
    'Жазылған Demo қайталауында кірістірілген бөлмені ашыңыз. Ойнату/кідірту, жылдамдық пен сырғытуды, сондай-ақ «Оқиғалардағы» маңыздылық сүзгілерін пайдаланыңыз. Кідіртілген салыстырмалы сілтеме үшін {at} қосыңыз: {deepLink} 32 с кідіртілген күйде ашылады.',
  'pg.replay.note':
    'Demo 39 оқиғадан тұратын кірістірілген фикстураны офлайн ойнатады — бұл тікелей трафик емес, қайталау оқиғалары сақталмайды. Уақыт терезелері (5m, 15m, 1h немесе 24h) «Тарихқа» жатады және бэкендке сұрау жібереді, Demo-ға емес.',
  'pg.replay.linkRecorded': 'Жазылған бөлме қайталауын ашу',
  'pg.replay.linkPaused': '32 с кідіртілген күйде ашу',

  'pg.logs.title': 'Жергілікті журнал алдын ала қарауы',
  'pg.logs.body':
    '«Журналдар» бөлімінде «Синтетикалық үлгіні жүктеу (демо)» опциясын немесе жергілікті журнал файлын таңдаңыз: нормаланған келісімшарт JSON, Suricata eve.json, Zeek notice.log TSV немесе Syslog RFC 5424.',
  'pg.logs.note':
    'Алдын ала қарау тек браузер жадында: ештеңе жіберілмейді немесе жүктелмейді, жазбалар сақталмайды, сахна мен тәуекел бағалары өзгермейді. Активтерді сәйкестендіру тек осы сеанста жүктелген түгендеуді пайдаланады (алдымен бөлмені ашыңыз); «Журналдарды» ашу бэкендке сұрау жасамайды. Алдын ала қарау жазбалары тікелей тәуекел немесе расталған анықтау емес.',
  'pg.logs.export':
    'Көрінетін нормаланған оқиға түрі, маңыздылық, формат немесе сәйкестік бойынша сүзіңіз және жазбалардың үстіндегі немесе астындағы «Алдыңғы/Келесіні» пайдаланыңыз. «Артық деректерсіз жиынтықты жүктеу (JSON)» барлық бірегей жазбалар үшін тек санақтардан тұратын бекітілген жиынтықтарды {filename} файлына сақтайды, сүзгілер мен бетке қарамастан — шикі жазбалар, хосттар, файл атаулары мен уақыттар жоқ — бірақ санақтар әлі де құпия болуы мүмкін; бөлісу алдында шешіңіз.',
  'pg.logs.link': 'Жергілікті журнал алдын ала қарауын ашу',

  'pg.ai.title': 'Сыртқы AI және MCP',
  'pg.ai.body':
    'Тек оқуға арналған баптау нұсқаулығы үшін AI кеңістігін ашыңыз. Ол жергілікті MCP серверін іске қоса алмайды немесе AI шақыра алмайды. Осы компьютердегі сыртқы клиентті loopback API және өзгерістер өшірілген күйде пайдаланыңыз.',
  'pg.ai.note':
    'Жазу құралдарын өшірулі ұстаңыз. Сыртқы AI клиентінің міндетті емес бэкенд талдауына қарамастан өз бағасы мен деректер саясаты болуы мүмкін, ал ол оқыған деректер осы компьютерден шығуы мүмкін. Міндетті емес бэкенд талдауы тек жергілікті бэкенд жасайтын шақыруларды басқарады. Жазылған қайталау оқиғалары сақталмайды, сондықтан MCP іздеуі оларды таба алмайды.',
  'pg.ai.link': 'AI және MCP нұсқаулығын ашу',

  'pg.figures.title': 'Суреттер және экспорт',
  'pg.figures.floor':
    'Синтетикалық кеңсе суреті үшін «Ғимарат → Қабат жоспарын» ашып, қабатты немесе бөлмені таңдап, «Қабат SVG жүктеу» түймесін басыңыз. Жергілікті ақ вектор ойдан шығарылған модель геометриясын, жалпы құрылғы белгілерін және тек тексерілген иллюстративті фикстура проекциясын пайдаланады — нақты жоспарлар мен телеметрия емес.',
  'pg.figures.timeline':
    'Дипломға қауіпсіз вектор: кірістірілген Demo-ны ашып, қажет сәтте кідіртіңіз, содан кейін «Параметрлер → Суреттер → Синтетикалық уақыт шкаласы SVG». Ол тек дәл кірістірілген Demo жүктелгенде пайда болады және {filename} файлын сақтайды: 39 оқиғадан тұратын толық фикстура деректері бар, тек салыстырмалы уақыттармен және уақыт шкаласы сүзгілерінсіз автономды ақ вектор.',
  'pg.figures.note':
    'Ағымдағы бөлменің басқа экспорттары (сахна PNG, HUD бар сахна PNG, күй JSON және экрандағы уақыт шкаласы SVG, егер көрсетілсе) артық деректерсіз емес және бөлме идентификаторларын, құрылғы атауларын, бэкенд күйін және көрінетін оқиғаларды қамтуы мүмкін — абай болыңыз. Күй JSON алдымен растауды сұрайды және тек оқуға арналған {api} (қосымша таңдалған актив тәуекелі) шақыруы мүмкін; «Болдырмау» ешбір сұрау жасамайды. Тек синтетикалық уақыт шкаласы SVG автономды Demo фикстура деректері болып табылады.',

  'pg.recovery.title': 'Деректер көзі, бос тізімдер және офлайн қалпына келтіру',
  'pg.recovery.provenance.term': 'Деректердің шығу тегі',
  'pg.recovery.provenance.def':
    'Кеңсе = синтетикалық фикстуралар. Бөлме Demo = жазылған қайталау. Журналдар = браузердегі жергілікті алдын ала қарау. AI беті = жергілікті нұсқаулық, байланыс жоқ. Ешқайсысы тікелей дәлел емес.',
  'pg.recovery.empty.term': 'Бос тізімдер',
  'pg.recovery.empty.def':
    'Тарих терезесі бос: ұзағырақ терезені немесе Demo-ны таңдаңыз. Оқиғалар сүзгіде қалды: маңыздылықты қайта қосыңыз немесе «Барлық маңыздылықтарды көрсету» опциясын пайдаланыңыз. Журнал сүзгілері жолдарды жасырды: «Сүзгілерді тазалау». Кеңсе бос: ғимарат модулі бұл жинақта қабаттар немесе оқиғалар бермеді.',
  'pg.recovery.graphics.term': '3D қалпына келтіру',
  'pg.recovery.graphics.def':
    '3D графика үзілсе, бөлме мен ғимарат кідіріп, қалпына келуін күтеді. Бөлме кез келген қайталауды тоқтатып, сол сахнаны жалғастырады; ғимарат сол қабатты, камераны және таңдалған дәлелдерді сақтап, «Қабат жоспарын ашу» опциясын ұсынады. Графика қайтпаса (шамамен 8 с), қабат жоспарын (WebGL-сыз), «Жаңартуды» немесе «Жұмыс кеңістігіне оралуды» пайдаланыңыз.',
  'pg.recovery.offline.term': 'Офлайн',
  'pg.recovery.offline.def':
    'Кеңсе, журналдар, AI нұсқаулығы және жазылған Demo офлайн жұмысын жалғастырады; Live және «Тарих» бэкендті қажет етеді. «Тарих» қате берсе, Demo-да қалыңыз немесе жергілікті бэкендті қалпына келтіріп, қайталаңыз.',
  'pg.recovery.rule.term': 'Қысқа ереже',
  'pg.recovery.rule.def':
    'Әрекет етпес бұрын деректердің шығу тегін оқыңыз: синтетикалық немесе алдын ала қаралған жазбалар ешқашан расталған дәлел болмайды.',

  'gd.rootAria': 'Көрнекі мини-демо',
  'gd.eyebrow': 'Көрнекі мини-демо',
  'gd.tabsAria': 'Мини-демо тақырыптары',
  'gd.play': 'Ойнату',
  'gd.pause': 'Кідірту',
  'gd.previous': 'Алдыңғы',
  'gd.next': 'Келесі',
  'gd.restart': 'Қайта бастау',
  'gd.previousAria': 'Алдыңғы қадам',
  'gd.nextAria': 'Келесі қадам',
  'gd.restartAria': 'Шолуды қайта бастау',
  'gd.playAria': 'Шолуды ойнату',
  'gd.pauseAria': 'Шолуды кідірту',
  'gd.stepCount': '{step} / {total} қадам',
  'gd.stepPrefix': '{step} / {total} қадам: ',
  'gd.stageAria': '«{badge}» шолуы, {step} / {total} қадам: {visual}',
  'gd.badge.illustrative': 'Иллюстрация',
  'gd.badge.concept': 'Тек концепция',

  'gd.topic.workspace': 'Жұмыс кеңістігі',
  'gd.topic.workspace.note':
    'Тек мысал — бөлмелеріңіз өз атауларын сақтайды.',
  'gd.topic.workspace.link': 'Жұмыс кеңістігін ашу',
  'gd.topic.workspace.step1.caption':
    'Жұмыс кеңістігінде бөлмелеріңіз бен сақталған орналасулар көрсетіледі.',
  'gd.topic.workspace.step1.visual':
    'Бос алдын ала қарау аймағының жанында «Кірістірілген бөлме» және «B бөлмесі» бар бөлмелер тізімі.',
  'gd.topic.workspace.step2.caption': 'Ашу үшін бөлме жолын таңдаңыз.',
  'gd.topic.workspace.step2.visual':
    'Меңзер «Кірістірілген бөлмені» таңдайды; жол ерекшеленіп, бөлме алдын ала қарау аймағында ашылады.',
  'gd.topic.workspace.step3.caption':
    'Өз бөлмеңізді қосу үшін «Жаңа кеңістікті» таңдаңыз.',
  'gd.topic.workspace.step3.visual':
    'Меңзер «Жаңа кеңістікті» басады, содан кейін тізімде жаңа бөлме жолы пайда болады.',

  'gd.topic.building': 'Ғимарат',
  'gd.topic.building.note':
    'Синтетикалық кеңсе — ойдан шығарылған мұнара, нақты нысан емес.',
  'gd.topic.building.link': 'Синтетикалық кеңсені ашу',
  'gd.topic.building.step1.caption':
    'Ойдан шығарылған кеңсе мұнарасын көру үшін «Ғимаратты» ашыңыз.',
  'gd.topic.building.step1.visual':
    'Бос қабат тақтасы мен қабат көрінісінің жанында иллюстративті қабаттары бар ойдан шығарылған мұнара.',
  'gd.topic.building.step2.caption':
    'Сахна жанындағы қабат тақтасынан қабатты таңдаңыз.',
  'gd.topic.building.step2.visual':
    'Меңзер 2-қабатты таңдайды; «2-қабат» түймесі мен мұнараның екінші қабаты ерекшеленеді.',
  'gd.topic.building.step3.caption':
    'Оны қарау үшін сол қабаттағы бөлмені басыңыз.',
  'gd.topic.building.step3.visual':
    'Меңзер 2A бөлмесін таңдайды; таңдау жолында 2-қабат пен 2A бөлмесі көрсетіледі.',

  'gd.topic.city': 'Қала',
  'gd.topic.city.note':
    'Тек концепция — қала бағыты бұл жинаққа интеграцияланбаған, сондықтан сілтеме жоқ.',
  'gd.topic.city.step1.caption':
    'Концепция: қала көрінісі нысандарды ғимарат, оқиғаларды байланыс ретінде көрсетеді.',
  'gd.topic.city.step1.visual':
    'Араларында пунктирлі оқиға байланыстары бар ғимарат түрінде салынған үш нысан.',
  'gd.topic.city.step2.caption':
    'Концепция: байланысты таңдау сол оқиғаны және екі нысанды да ерекшелер еді.',
  'gd.topic.city.step2.visual':
    'Меңзер A және B нысандары арасындағы пунктирлі байланысты таңдайды; байланыс пен екі нысан ерекшеленеді.',
  'gd.topic.city.step3.caption':
    'Концепция: таңдау жолы оқиға байланысы мен оның екі ұшын көрсетер еді.',
  'gd.topic.city.step3.visual':
    'Таңдалған байланыс жолы A және B нысандарын атап, олардың байланысы ерекшеленген күйде қалады.',

  'gd.topic.logs': 'Журналдар',
  'gd.topic.logs.note':
    'Тек мысал — браузер жадындағы синтетикалық алдын ала қарау; ештеңе жіберілмейді немесе сақталмайды.',
  'gd.topic.logs.link': 'Жергілікті журнал алдын ала қарауын ашу',
  'gd.topic.logs.step1.caption':
    '«Журналдарды» ашып, синтетикалық үлгіні немесе жергілікті файлды таңдаңыз.',
  'gd.topic.logs.step1.visual':
    'Меңзер бос жергілікті алдын ала қарау аймағының жанындағы «Үлгіні жүктеуді» басады.',
  'gd.topic.logs.step2.caption':
    'Алдын ала қарау жолдары браузер жадында; түрі немесе маңыздылығы бойынша сүзіңіз.',
  'gd.topic.logs.step2.visual':
    'Үш алдын ала қарау жолы пайда болып, меңзер маңыздылық сүзгісін таңдайды.',
  'gd.topic.logs.step3.caption':
    'Ештеңе жүктелмейді; сахна мен тәуекел бағалары өзгеріссіз қалады.',
  'gd.topic.logs.step3.visual':
    'Алдын ала қарау «Тек жергілікті» деп белгіленіп, құлып тақтасы ештеңе жүктелмейтінін көрсетеді.',

  'gd.topic.replay': 'Қайталау',
  'gd.topic.replay.note':
    'Тек мысал — кірістірілген жазылған фикстура, тікелей трафик емес.',
  'gd.topic.replay.link': '32 с кідіртілген күйде ашу',
  'gd.topic.replay.step1.caption':
    'Кірістірілген бөлмеде жазылған Demo-ны ашыңыз.',
  'gd.topic.replay.step1.visual':
    'Меңзер қайталау режимдері тақтасындағы Demo-ны «Модельденген демо» белгісінің жанында таңдайды.',
  'gd.topic.replay.step2.caption':
    'Оқиғаларын қадамдап өту үшін «Ойнату» немесе «Кідіртуді» басыңыз.',
  'gd.topic.replay.step2.visual':
    'Ойнату белсенді; ойнату көрсеткіші жазылған уақыт шкаласы бойынша 00:12-ге жылжиды.',
  'gd.topic.replay.step3.caption':
    'Сырғыту жолағын кез келген нүктеге, мысалы 32 с-ге сүйреңіз.',
  'gd.topic.replay.step3.visual':
    'Меңзер сырғыту тұтқасын 32 с-ге сүйрейді, ал уақыт белгісі 00:32 / 00:59 көрсетеді.',

  'gd.svg.workspace': 'Кеңістік',
  'gd.svg.newSpace': 'Жаңа',
  'gd.svg.builtInRoom': 'Кірістірілген бөлме',
  'gd.svg.roomB': 'B бөлмесі',
  'gd.svg.roomView': 'БӨЛМЕ КӨРІНІСІ',
  'gd.svg.selectRoom': 'Бөлмені таңдаңыз',
  'gd.svg.roomOpen': 'Бөлме ашық',
  'gd.svg.newRoom': 'Жаңа бөлме',
  'gd.svg.fictionalTower': 'ОЙДАН ШЫҒАРЫЛҒАН МҰНАРА',
  'gd.svg.floorBar': 'ҚАБАТ ТАҚТАСЫ',
  'gd.svg.pickFloor': 'Қабатты таңдаңыз',
  'gd.svg.floorView': 'Қабат көрінісі',
  'gd.svg.floor2': '2-қабат',
  'gd.svg.selectedFloor2': 'Таңдалды: 2-қабат',
  'gd.svg.selectedFloorRoom': 'Таңдалды: 2-қабат · 2A бөлме',
  'gd.svg.floorTag4': '4Қ',
  'gd.svg.floorTag3': '3Қ',
  'gd.svg.floorTag2': '2Қ',
  'gd.svg.floorTag1': '1Қ',
  'gd.svg.siteA': 'Нысан A',
  'gd.svg.siteB': 'Нысан B',
  'gd.svg.siteC': 'Нысан C',
  'gd.svg.selectedLink': 'Байланыс · {siteA} → {siteB}',
  'gd.svg.conceptOnly': 'ТЕК КОНЦЕПЦИЯ',
  'gd.svg.conceptPreview': 'КОНЦЕПЦИЯ — БҰЛ ЖИНАҚТА ЖОҚ',
  'gd.svg.logs': 'Журналдар',
  'gd.svg.loadSample': 'Үлгіні жүктеу',
  'gd.svg.orChooseFile': 'немесе жергілікті файл',
  'gd.svg.preview': 'ҚАРАУ',
  'gd.svg.localLabel': 'ЖЕРГІЛІКТІ',
  'gd.svg.previewHere': 'Мұнда алдын ала қарау пайда болады',
  'gd.svg.type': 'түрі',
  'gd.svg.severity': 'маңыздылық',
  'gd.svg.match': 'сәйкестік',
  'gd.svg.localOnly': 'Тек жергілікті',
  'gd.svg.browserMemory': 'Браузер жады',
  'gd.svg.nothingUploaded':
    'Ештеңе жүктелмеді · сахна мен тәуекел бағалары өзгеріссіз',
  'gd.svg.live': 'Live',
  'gd.svg.demo': 'Demo',
  'gd.svg.history': 'Тарих',
  'gd.svg.simulatedDemo': 'ҮЛГІЛЕНГЕН ДЕМО',
  'gd.svg.pausedAt': '32 с кідіртілген',
  'gd.svg.seconds32': '32 с',
};

export const GUIDE_MESSAGES: Readonly<Record<Locale, Readonly<Record<GuideMessageKey, string>>>> = {
  en: guideEn,
  ru: guideRu,
  kk: guideKk,
};

function interpolate(template: string, params: GuideParams | undefined): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    return String(params[name]);
  });
}

/**
 * Resolve a Guide message for one locale (defaults to the active shell locale from getLocale).
 * Unknown locales and missing keys fall back to English, then to the key itself.
 */
export function guideText(
  key: GuideMessageKey,
  locale: Locale = getLocale(),
  params?: GuideParams,
): string {
  const active: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  const template = GUIDE_MESSAGES[active][key] ?? guideEn[key] ?? key;
  return interpolate(template, params);
}
