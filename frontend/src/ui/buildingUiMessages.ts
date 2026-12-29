/**
 * Building-page-only EN/RU/KK copy missing from the shared dictionaries.
 *
 * Shared keys that are already accurate (title, callout, export labels, counts, etc.) are read
 * through `t()`/`translate()`. The stale shared model note/option keys (10 floors) are never used:
 * counts and model lines are built from the parsed model. Raw model names, room/device names,
 * floor IDs, fixture labels and records are data and never pass through translation.
 */
import { formatNumber, getLocale, translate, type Locale, type MessageKey } from '../i18n';
import type { Message, MessageParams, PluralCategory, PluralMessage } from '../i18n/types';
import {
  describePick,
  isRecord,
  viewLabel,
  type BuildingFallbackKind,
  type BuildingModel,
  type BuildingPick,
  type BuildingView,
  type PickDescription,
} from './buildingData';

export const buildingEn = {
  'page.asideAria': 'Synthetic office controls',
  'page.viewAria': 'Building view',
  'page.modeGroupAria': 'View mode',
  'page.contextEyebrow': '3D view · Synthetic office',
  'page.modelLine': '{name} · {floors} · fictional synthetic model',
  'page.modelOption': '{name} · {floors}',
  'page.stageTag3d': 'Synthetic {name} · demo fixtures',
  'page.stageTag2d': 'Schematic {name} · synthetic demo',
  'page.contextInterruptedLive':
    '3D graphics interrupted. Waiting for graphics to recover. Your view is preserved.',
  'page.contextTerminalLive': '3D graphics could not recover. Reload or go back to the workspace.',
  'page.contextRestoredLive': '3D view restored. Your view is preserved.',
  'page.viewUnavailable': 'View switching is not available from this scene build.',
  'page.viewFailed': 'Could not switch to {view}.',
  'page.viewAnnounce': 'View: {view}.',
  'page.selectedDevice': 'Selected device: {title} · {context}.',
  'page.selectedTarget': 'Selected {kind}: {title}{context}.',
  'page.viewingFloorPlan': 'Viewing {name} floor plan.',
  'page.viewingScene': 'Viewing {name} scene.',
  'page.pickingUnavailable': 'Scene picking is not available from this scene build.',
  'page.noPick': 'No floor, room or device at that point.',
  'page.evidenceUnavailable': 'Evidence highlighting is not available from this scene build.',
  'page.evidenceShowFailed': 'Could not show the synthetic event in this scene.',
  'page.evidenceCouldNotShow': 'The scene could not show “{label}”.',
  'page.evidenceShowing': 'Showing synthetic event: {label}. Demo fixture only.',
  'page.evidenceCleared': 'Synthetic evidence cleared.',
  'page.eventAria': 'Show synthetic event: {label}{target}{summary}',
  'page.eventMetaFallback': 'Synthetic fixture',
  'page.syntheticEvent': 'Synthetic event {number}',
  'page.mode3dUnavailableTitle': '3D view is not available in this build',
  'page.mode3dRetryTitle': 'Retry loading the 3D view',
  'page.mode2dLoadingAria': 'Floor plan (2D schematic), loading',
  'page.mode3dAria': '3D synthetic {name} office building demonstration',
  'page.loading2d': 'Loading the 2D floor plan. The 3D view stays available.',
  'page.loading2dShort': 'Loading the 2D floor plan.',
  'page.cancel2d3d': 'Floor plan loading cancelled. Continuing with the 3D view.',
  'page.cancel2d': 'Floor plan loading cancelled.',
  'page.floorPlanFailedKeep': 'Floor plan could not be loaded. Continuing with the current view.',
  'page.floorPlanFailedBack3d': 'Floor plan could not be shown. Returning to the 3D view.',
  'page.mode3dUnavailable2d': '3D view is not available in this build. Floor plan shown.',
  'page.mode3dView': '3D view: {name}.',
  'page.mode3dFailedLoading': '3D view could not start. Loading the floor plan.',
  'page.mode3dFailed2d': '3D view could not start. Floor plan shown instead.',
  'page.floorPlanReady': 'Floor plan ready: {name} · {floors}. Synthetic demo only.',
  'page.trying3d': 'Trying the 3D view again.',
  'page.loadingModel2d': 'Loading the {name} floor plan.',
  'page.fallbackEyebrowDemo': 'Building · Synthetic demonstration',
  'page.fallbackEyebrowRender': 'Building · 3D rendering',
  'page.fallbackEyebrowSchematic': 'Building · 2D schematic',
  'page.fallbackMissingBody':
    'The building scene module is not part of this build yet, so the interactive synthetic office is not shown. No telemetry or room data is loaded here.',
  'page.fallbackMissingNote':
    'When the building scene module is merged, the interactive synthetic office, floor/room controls and demo evidence appear on this page.',
  'page.fallbackMissingSource': 'Shell-owned fallback · synthetic office not loaded',
  'page.fallbackLoadErrorBody':
    'The building scene module failed to load, so the synthetic office is not shown. No telemetry or room data is loaded here.',
  'page.fallbackLoadErrorNote': 'Check the connection and reload; the rest of the workspace still works.',
  'page.fallbackLoadErrorSource': 'Shell-owned fallback · module failed to load',
  'page.fallbackInvalidBody':
    'The building scene module is present but did not expose the expected scene interface, so the synthetic office is not shown.',
  'page.fallbackInvalidNote': 'No telemetry or room data is loaded here.',
  'page.fallbackInvalidSource': 'Shell-owned fallback · incompatible module',
  'page.fallbackRenderBody':
    'The synthetic office scene could not start in this browser, usually because WebGL is disabled or unsupported. The workspace, log import and AI tools still work.',
  'page.fallbackRenderNote':
    'Enable WebGL or hardware acceleration in this browser, then reload to try the office again.',
  'page.fallbackRenderSource': 'Shell-owned fallback · 3D scene could not start',
  'page.fallbackSchematicBody':
    'The 2D schematic view could not start in this browser. The workspace, log import and AI tools still work.',
  'page.fallbackSchematicNote':
    'Reload to try the synthetic office again, or go back to the workspace.',
  'page.fallbackSchematicSource': 'Shell-owned fallback · 2D schematic could not start',
  'page.renderLinksAria': 'Available destinations',
  'page.renderLinkLogsDesc': 'Import local log files',
  'page.renderLinkAiDesc': 'AI analysis, skills and MCP',
  'page.pickNotListed': 'Not listed in the building model',
  'page.pickTarget': 'Target',
  'page.pickUnknown': 'Unknown',
  'notice.chunkText':
    'The optional 3D building download failed. The 2D floor plan works independently; retry the 3D download only when you choose.',
  'notice.missingText':
    'This build has no optional 3D building module. The 2D floor plan is shown instead.',
  'notice.invalidText':
    'The optional 3D building module did not expose the expected scene interface. The 2D floor plan is shown instead.',
  'notice.stillErrorText':
    'The optional 3D building download is still unavailable. The 2D floor plan keeps working.',

  'floor.backTo': 'Leave overview, back to {floor}',
  'floor.noPrev': 'No previous floor',
  'floor.prev': 'Previous floor: {label}',
  'floor.noNext': 'No next floor',
  'floor.next': 'Next floor: {label}',
  'floor.overviewAnnounce': 'Overview: whole building.',
  'floor.viewAnnounce': 'View: {context}.',
  'floor.switchFailed': 'Could not switch the view.',

  'discovery.help':
    'Type to filter results. Press Down Arrow to move into the results, Up and Down Arrow to move between them, Enter to open, Escape to clear.',
  'discovery.filterFloors': 'Floors',
  'discovery.filterRooms': 'Rooms',
  'discovery.filterDevices': 'Devices',
  'discovery.resultsAria': 'Search results',
  'discovery.noMatch': 'No matches for “{query}”. Try a shorter name.',
  'discovery.noMatchFiltered':
    'No matches for “{query}” with these filters. Try a shorter name or reset.',
  'discovery.emptyKind': 'No {kind} to show. Reset the filters.',
  'discovery.emptyKindOnFloor': 'No {kind} on {floor} to show. Reset the filters.',
  'discovery.kindPluralFloor': 'floors',
  'discovery.kindPluralRoom': 'rooms',
  'discovery.kindPluralDevice': 'devices',
  'discovery.kindPluralEntry': 'entries',
  'discovery.searchCleared': 'Search cleared.',
  'discovery.noMatches': 'No matches.',
  'discovery.showingAll': 'Showing all {results}.',
  'discovery.showingFirst': '{results}. Showing the first {shown}.',
  'discovery.summaryShowing': 'Showing {shown} of {total} results',
  'discovery.summaryNoMatches': 'No matches',
  'discovery.showAll': 'Show all {total} results',
  'discovery.openFailed': 'Could not open {title}.',
  'discovery.unavailable': '{kind} {title} is not available from this scene build.',
  'discovery.openedDevice': 'Opened device {title} in {context}.',
  'discovery.openedEntry': 'Opened {kind} {title}.',
  'discovery.quickRooms': 'Rooms on this floor',
  'discovery.quickDevices': 'Devices in this room',
  'discovery.quickMore': '+{count} more — search to narrow.',
  'discovery.filtersCleared': 'Filters cleared.',

  'count.events': { one: '{count} event', other: '{count} events' },
  'count.results': { one: '{count} result', other: '{count} results' },

  'schematics.planAria':
    'Schematic floor plan of the fictional {model}, {floor}. {rooms}, {devices}. Fictional demonstration geometry, not a real facility plan.',
  'schematics.onRoute': 'On synthetic route',
  'schematics.noFloors': 'The model does not list any floors.',
  'schematics.directoryAria': 'Floor directory',
  'schematics.overviewEyebrow': 'Whole building · floor directory',
  'schematics.overviewLead':
    'Choose a floor to open its schematic floor plan. This is a floor directory, not an elevation drawing.',
  'schematics.chooseRoom': 'Choose a room above to list its devices.',
  'schematics.roomEmpty': 'This room has no devices in the model.',
  'schematics.planSectionAria': 'Schematic floor plan',
  'schematics.planEyebrow': '2D floor plan · synthetic schematic',
  'schematics.planLead':
    'Fictional demonstration geometry from the demo model — not a real facility plan, network or telemetry.',
  'schematics.exportHint':
    'Print-ready local SVG · fictional synthetic floor only · no identifiers or live data',
  'schematics.pickerAria': 'Floor plan selection',
  'schematics.roomsOn': 'Rooms on {floor}',
  'schematics.devicesIn': 'Devices in {room}',
  'schematics.devicesOn': 'Devices on {floor}',
  'schematics.routeScopeFloor': 'on {floor}',
  'schematics.routeScopeDirectory': 'in the floor directory',
  'schematics.selectFloorCable':
    'Select a floor to see its depicted cable. No route is drawn on the directory.',
  'schematics.continuationUp': 'Continues up to {floor} via riser',
  'schematics.continuationDown': 'Continues down to {floor} via riser',
  'schematics.continuationTo': 'Continues to {floor} via riser',
  'schematics.continuationFromTo': 'Continues from {from} to {to} via riser',
  'schematics.continuationArrives': 'Arrives from {floor} via riser',
  'schematics.continuationSuffix':
    'Cross-floor continuation is shown as text only; no cable is invented across floors.',
  'schematics.routeNoDevice': 'This fixture route has no device or depicted cable on {floor}.',
  'schematics.routeNoSegment':
    'No floor-level cable segment is drawn on {floor}. Follow the continuation or the hop sequence.',
  'schematics.routePanelAria': 'Synthetic route legend and hop sequence',
  'schematics.illustrativeCable': 'Illustrative cable projection {scope}',
  'schematics.routeNote':
    'Synthetic demo fixture only — not observed telemetry and not a causal path. Only the validated depicted cable segment is drawn.',
  'schematics.hopsTitle': 'Illustrative hop sequence',
  'schematics.hopsSub': 'synthetic fixture · not observed',
  'schematics.hostAria':
    '2D schematic of the fictional {model}. {context}. Use the floor, room and device controls to select targets.',
  'schematics.contextDirectory': 'Whole building floor directory',
  'schematics.exportNoFloor': 'Choose a floor to export. Nothing was downloaded.',
  'schematics.exportChanged':
    'The floor view changed before export. Nothing was downloaded.',
  'schematics.exportSaveFailed':
    'Could not save the synthetic floor SVG. Nothing was downloaded.',
} as const satisfies Record<string, Message>;

export type BuildingMessageKey = keyof typeof buildingEn & string;

const ru: Record<BuildingMessageKey, Message> = {
  'page.asideAria': 'Управление синтетическим офисом',
  'page.viewAria': 'Вид здания',
  'page.modeGroupAria': 'Режим просмотра',
  'page.contextEyebrow': '3D-вид · Синтетический офис',
  'page.modelLine': '{name} · {floors} · вымышленная синтетическая модель',
  'page.modelOption': '{name} · {floors}',
  'page.stageTag3d': 'Синтетика · {name} · демо-фикстуры',
  'page.stageTag2d': 'Схема · {name} · синтетическое демо',
  'page.contextInterruptedLive':
    '3D-графика прервана. Ожидание восстановления. Ваш вид сохранён.',
  'page.contextTerminalLive':
    '3D-графика не восстановилась. Перезагрузите страницу или вернитесь в рабочее пространство.',
  'page.contextRestoredLive': '3D-вид восстановлен. Ваш вид сохранён.',
  'page.viewUnavailable': 'Переключение видов недоступно в этой сборке сцены.',
  'page.viewFailed': 'Не удалось переключиться на {view}.',
  'page.viewAnnounce': 'Вид: {view}.',
  'page.selectedDevice': 'Выбрано устройство: {title} · {context}.',
  'page.selectedTarget': 'Выбрано: {kind} — {title}{context}.',
  'page.viewingFloorPlan': 'Показан план этажа {name}.',
  'page.viewingScene': 'Показана сцена {name}.',
  'page.pickingUnavailable': 'Выбор на сцене недоступен в этой сборке сцены.',
  'page.noPick': 'В этой точке нет этажа, комнаты или устройства.',
  'page.evidenceUnavailable': 'Подсветка доказательств недоступна в этой сборке сцены.',
  'page.evidenceShowFailed': 'Не удалось показать синтетическое событие на сцене.',
  'page.evidenceCouldNotShow': 'Сцена не смогла показать «{label}».',
  'page.evidenceShowing': 'Показано синтетическое событие: {label}. Только демо-фикстура.',
  'page.evidenceCleared': 'Синтетические доказательства очищены.',
  'page.eventAria': 'Показать синтетическое событие: {label}{target}{summary}',
  'page.eventMetaFallback': 'Синтетическая фикстура',
  'page.syntheticEvent': 'Синтетическое событие {number}',
  'page.mode3dUnavailableTitle': '3D-вид недоступен в этой сборке',
  'page.mode3dRetryTitle': 'Повторить загрузку 3D-вида',
  'page.mode2dLoadingAria': 'План этажа (2D-схема), загрузка',
  'page.mode3dAria': '3D-демонстрация синтетического офисного здания {name}',
  'page.loading2d': 'Загрузка 2D-плана этажа. 3D-вид остаётся доступным.',
  'page.loading2dShort': 'Загрузка 2D-плана этажа.',
  'page.cancel2d3d': 'Загрузка плана этажа отменена. Продолжаем с 3D-видом.',
  'page.cancel2d': 'Загрузка плана этажа отменена.',
  'page.floorPlanFailedKeep':
    'Не удалось загрузить план этажа. Продолжаем с текущим видом.',
  'page.floorPlanFailedBack3d': 'Не удалось показать план этажа. Возврат к 3D-виду.',
  'page.mode3dUnavailable2d': '3D-вид недоступен в этой сборке. Показан план этажа.',
  'page.mode3dView': '3D-вид: {name}.',
  'page.mode3dFailedLoading': '3D-вид не запустился. Загрузка плана этажа.',
  'page.mode3dFailed2d': '3D-вид не запустился. Вместо него показан план этажа.',
  'page.floorPlanReady': 'План этажа готов: {name} · {floors}. Только синтетическое демо.',
  'page.trying3d': 'Повторная попытка открыть 3D-вид.',
  'page.loadingModel2d': 'Загрузка плана этажа {name}.',
  'page.fallbackEyebrowDemo': 'Здание · Синтетическая демонстрация',
  'page.fallbackEyebrowRender': 'Здание · 3D-отрисовка',
  'page.fallbackEyebrowSchematic': 'Здание · 2D-схема',
  'page.fallbackMissingBody':
    'Модуль сцены здания ещё не входит в эту сборку, поэтому интерактивный синтетический офис не показан. Телеметрия и данные комнат здесь не загружаются.',
  'page.fallbackMissingNote':
    'После подключения модуля сцены здания на этой странице появятся интерактивный синтетический офис, управление этажами и комнатами и демо-доказательства.',
  'page.fallbackMissingSource': 'Резерв оболочки · синтетический офис не загружен',
  'page.fallbackLoadErrorBody':
    'Не удалось загрузить модуль сцены здания, поэтому синтетический офис не показан. Телеметрия и данные комнат здесь не загружаются.',
  'page.fallbackLoadErrorNote':
    'Проверьте подключение и перезагрузите страницу; остальное рабочее пространство продолжает работать.',
  'page.fallbackLoadErrorSource': 'Резерв оболочки · модуль не загрузился',
  'page.fallbackInvalidBody':
    'Модуль сцены здания присутствует, но не предоставил ожидаемый интерфейс сцены, поэтому синтетический офис не показан.',
  'page.fallbackInvalidNote': 'Телеметрия и данные комнат здесь не загружаются.',
  'page.fallbackInvalidSource': 'Резерв оболочки · несовместимый модуль',
  'page.fallbackRenderBody':
    'Синтетическая сцена офиса не запустилась в этом браузере — обычно из-за отключённого или неподдерживаемого WebGL. Рабочее пространство, импорт журналов и ИИ-инструменты по-прежнему работают.',
  'page.fallbackRenderNote':
    'Включите WebGL или аппаратное ускорение в браузере и перезагрузите страницу, чтобы снова попробовать офис.',
  'page.fallbackRenderSource': 'Резерв оболочки · 3D-сцена не запустилась',
  'page.fallbackSchematicBody':
    '2D-схема не запустилась в этом браузере. Рабочее пространство, импорт журналов и ИИ-инструменты по-прежнему работают.',
  'page.fallbackSchematicNote':
    'Перезагрузите страницу, чтобы снова попробовать синтетический офис, или вернитесь в рабочее пространство.',
  'page.fallbackSchematicSource': 'Резерв оболочки · 2D-схема не запустилась',
  'page.renderLinksAria': 'Доступные разделы',
  'page.renderLinkLogsDesc': 'Импорт локальных файлов журналов',
  'page.renderLinkAiDesc': 'ИИ-анализ, навыки и MCP',
  'page.pickNotListed': 'Нет в модели здания',
  'page.pickTarget': 'Цель',
  'page.pickUnknown': 'Неизвестно',
  'notice.chunkText':
    'Необязательная загрузка 3D-здания не удалась. 2D-план этажа работает независимо; повторите загрузку 3D только по желанию.',
  'notice.missingText':
    'В этой сборке нет необязательного 3D-модуля здания. Вместо него показан 2D-план этажа.',
  'notice.invalidText':
    'Необязательный 3D-модуль здания не предоставил ожидаемый интерфейс сцены. Вместо него показан 2D-план этажа.',
  'notice.stillErrorText':
    'Необязательная загрузка 3D-здания всё ещё недоступна. 2D-план этажа продолжает работать.',

  'floor.backTo': 'Выйти из обзора, вернуться к {floor}',
  'floor.noPrev': 'Предыдущего этажа нет',
  'floor.prev': 'Предыдущий этаж: {label}',
  'floor.noNext': 'Следующего этажа нет',
  'floor.next': 'Следующий этаж: {label}',
  'floor.overviewAnnounce': 'Обзор: всё здание.',
  'floor.viewAnnounce': 'Вид: {context}.',
  'floor.switchFailed': 'Не удалось переключить вид.',

  'discovery.help':
    'Вводите текст для фильтрации. Стрелка вниз переводит к результатам, стрелки вверх и вниз перемещают по ним, Enter открывает, Escape очищает.',
  'discovery.filterFloors': 'Этажи',
  'discovery.filterRooms': 'Комнаты',
  'discovery.filterDevices': 'Устройства',
  'discovery.resultsAria': 'Результаты поиска',
  'discovery.noMatch': 'Нет совпадений по «{query}». Попробуйте более короткое название.',
  'discovery.noMatchFiltered':
    'Нет совпадений по «{query}» с этими фильтрами. Попробуйте более короткое название или сбросьте фильтры.',
  'discovery.emptyKind': 'Нет элементов «{kind}» для показа. Сбросьте фильтры.',
  'discovery.emptyKindOnFloor': 'Нет элементов «{kind}» на {floor}. Сбросьте фильтры.',
  'discovery.kindPluralFloor': 'этажей',
  'discovery.kindPluralRoom': 'комнат',
  'discovery.kindPluralDevice': 'устройств',
  'discovery.kindPluralEntry': 'записей',
  'discovery.searchCleared': 'Поиск очищен.',
  'discovery.noMatches': 'Совпадений нет.',
  'discovery.showingAll': 'Показаны все результаты: {results}.',
  'discovery.showingFirst': 'Всего: {results}. Показаны первые {shown}.',
  'discovery.summaryShowing': 'Показано {shown} из {total} результатов',
  'discovery.summaryNoMatches': 'Совпадений нет',
  'discovery.showAll': 'Показать все результаты ({total})',
  'discovery.openFailed': 'Не удалось открыть {title}.',
  'discovery.unavailable': 'В этой сборке сцены недоступно: {kind} {title}.',
  'discovery.openedDevice': 'Открыто устройство {title} в {context}.',
  'discovery.openedEntry': 'Открыто: {kind} {title}.',
  'discovery.quickRooms': 'Комнаты на этом этаже',
  'discovery.quickDevices': 'Устройства в этой комнате',
  'discovery.quickMore': '+{count} ещё — уточните поиск.',
  'discovery.filtersCleared': 'Фильтры сброшены.',

  'count.events': {
    one: '{count} событие',
    few: '{count} события',
    many: '{count} событий',
    other: '{count} события',
  },
  'count.results': {
    one: '{count} результат',
    few: '{count} результата',
    many: '{count} результатов',
    other: '{count} результата',
  },

  'schematics.planAria':
    'Схематический план этажа вымышленного объекта {model}, {floor}. {rooms}, {devices}. Вымышленная демонстрационная геометрия, не реальный план объекта.',
  'schematics.onRoute': 'На синтетическом маршруте',
  'schematics.noFloors': 'Модель не содержит этажей.',
  'schematics.directoryAria': 'Каталог этажей',
  'schematics.overviewEyebrow': 'Всё здание · каталог этажей',
  'schematics.overviewLead':
    'Выберите этаж, чтобы открыть его схематический план. Это каталог этажей, а не чертёж фасада.',
  'schematics.chooseRoom': 'Выберите комнату выше, чтобы увидеть её устройства.',
  'schematics.roomEmpty': 'В этой комнате нет устройств в модели.',
  'schematics.planSectionAria': 'Схематический план этажа',
  'schematics.planEyebrow': '2D-план этажа · синтетическая схема',
  'schematics.planLead':
    'Вымышленная демонстрационная геометрия из демо-модели — не реальный план объекта, сети или телеметрии.',
  'schematics.exportHint':
    'Локальный SVG для печати · только вымышленный синтетический этаж · без идентификаторов и живых данных',
  'schematics.pickerAria': 'Выбор на плане этажа',
  'schematics.roomsOn': 'Комнаты на {floor}',
  'schematics.devicesIn': 'Устройства в {room}',
  'schematics.devicesOn': 'Устройства на {floor}',
  'schematics.routeScopeFloor': 'на {floor}',
  'schematics.routeScopeDirectory': 'в каталоге этажей',
  'schematics.selectFloorCable':
    'Выберите этаж, чтобы увидеть изображённый кабель. В каталоге маршрут не рисуется.',
  'schematics.continuationUp': 'Продолжается вверх до {floor} по стояку',
  'schematics.continuationDown': 'Продолжается вниз до {floor} по стояку',
  'schematics.continuationTo': 'Продолжается до {floor} по стояку',
  'schematics.continuationFromTo': 'Продолжается с {from} до {to} по стояку',
  'schematics.continuationArrives': 'Приходит с {floor} по стояку',
  'schematics.continuationSuffix':
    'Межэтажное продолжение показано только текстом; кабель между этажами не придумывается.',
  'schematics.routeNoDevice': 'На {floor} нет устройства или изображённого кабеля этого фикстурного маршрута.',
  'schematics.routeNoSegment':
    'На {floor} не нарисован поуровневый сегмент кабеля. Следуйте продолжению или последовательности переходов.',
  'schematics.routePanelAria': 'Легенда синтетического маршрута и последовательность переходов',
  'schematics.illustrativeCable': 'Иллюстративная проекция кабеля {scope}',
  'schematics.routeNote':
    'Только синтетическая демо-фикстура — не наблюдаемая телеметрия и не причинный путь. Нарисован только проверенный изображённый сегмент кабеля.',
  'schematics.hopsTitle': 'Иллюстративная последовательность переходов',
  'schematics.hopsSub': 'синтетическая фикстура · не наблюдается',
  'schematics.hostAria':
    '2D-схема вымышленного объекта {model}. {context}. Используйте элементы этажей, комнат и устройств для выбора цели.',
  'schematics.contextDirectory': 'Каталог этажей всего здания',
  'schematics.exportNoFloor': 'Выберите этаж для экспорта. Ничего не скачано.',
  'schematics.exportChanged': 'Вид этажа изменился до экспорта. Ничего не скачано.',
  'schematics.exportSaveFailed': 'Не удалось сохранить синтетический SVG этажа. Ничего не скачано.',
};

const kk: Record<BuildingMessageKey, Message> = {
  'page.asideAria': 'Синтетикалық кеңсе басқаруы',
  'page.viewAria': 'Ғимарат көрінісі',
  'page.modeGroupAria': 'Көрініс режимі',
  'page.contextEyebrow': '3D көрініс · Синтетикалық кеңсе',
  'page.modelLine': '{name} · {floors} · ойдан шығарылған синтетикалық модель',
  'page.modelOption': '{name} · {floors}',
  'page.stageTag3d': 'Синтетика · {name} · демо фикстуралар',
  'page.stageTag2d': 'Схема · {name} · синтетикалық демо',
  'page.contextInterruptedLive':
    '3D графика үзілді. Қалпына келуін күту. Көрінісіңіз сақталған.',
  'page.contextTerminalLive':
    '3D графика қалпына келмеді. Қайта жүктеңіз немесе жұмыс кеңістігіне оралыңыз.',
  'page.contextRestoredLive': '3D көрінісі қалпына келді. Көрінісіңіз сақталған.',
  'page.viewUnavailable': 'Бұл сахна жинағында көріністі ауыстыру қолжетімсіз.',
  'page.viewFailed': '{view} көрінісіне ауысу мүмкін болмады.',
  'page.viewAnnounce': 'Көрініс: {view}.',
  'page.selectedDevice': 'Құрылғы таңдалды: {title} · {context}.',
  'page.selectedTarget': 'Таңдалды: {kind} — {title}{context}.',
  'page.viewingFloorPlan': '{name} қабат жоспары көрсетілуде.',
  'page.viewingScene': '{name} сахнасы көрсетілуде.',
  'page.pickingUnavailable': 'Сахнадан таңдау бұл сахна жинағында қолжетімсіз.',
  'page.noPick': 'Бұл нүктеде қабат, бөлме немесе құрылғы жоқ.',
  'page.evidenceUnavailable': 'Дәлелдерді бөлектеу бұл сахна жинағында қолжетімсіз.',
  'page.evidenceShowFailed': 'Синтетикалық оқиғаны сахнада көрсету мүмкін болмады.',
  'page.evidenceCouldNotShow': 'Сахна «{label}» оқиғасын көрсете алмады.',
  'page.evidenceShowing': 'Синтетикалық оқиға көрсетілуде: {label}. Тек демо фикстура.',
  'page.evidenceCleared': 'Синтетикалық дәлелдер тазаланды.',
  'page.eventAria': 'Синтетикалық оқиғаны көрсету: {label}{target}{summary}',
  'page.eventMetaFallback': 'Синтетикалық фикстура',
  'page.syntheticEvent': 'Синтетикалық оқиға {number}',
  'page.mode3dUnavailableTitle': '3D көрініс бұл жинақта қолжетімсіз',
  'page.mode3dRetryTitle': '3D көрінісін қайта жүктеу',
  'page.mode2dLoadingAria': 'Қабат жоспары (2D схема), жүктелуде',
  'page.mode3dAria': '3D синтетикалық {name} кеңсе ғимаратының көрсетілімі',
  'page.loading2d': '2D қабат жоспары жүктелуде. 3D көрінісі қолжетімді болып қалады.',
  'page.loading2dShort': '2D қабат жоспары жүктелуде.',
  'page.cancel2d3d': 'Қабат жоспарын жүктеу тоқтатылды. 3D көрінісімен жалғастыру.',
  'page.cancel2d': 'Қабат жоспарын жүктеу тоқтатылды.',
  'page.floorPlanFailedKeep':
    'Қабат жоспарын жүктеу мүмкін болмады. Ағымдағы көрініспен жалғастыру.',
  'page.floorPlanFailedBack3d': 'Қабат жоспарын көрсету мүмкін болмады. 3D көрінісіне оралу.',
  'page.mode3dUnavailable2d': '3D көрініс бұл жинақта қолжетімсіз. Қабат жоспары көрсетілді.',
  'page.mode3dView': '3D көрініс: {name}.',
  'page.mode3dFailedLoading': '3D көрінісі іске қосылмады. Қабат жоспары жүктелуде.',
  'page.mode3dFailed2d': '3D көрінісі іске қосылмады. Оның орнына қабат жоспары көрсетілді.',
  'page.floorPlanReady': 'Қабат жоспары дайын: {name} · {floors}. Тек синтетикалық демо.',
  'page.trying3d': '3D көрінісін қайта ашу әрекеті.',
  'page.loadingModel2d': '{name} қабат жоспары жүктелуде.',
  'page.fallbackEyebrowDemo': 'Ғимарат · Синтетикалық көрсетілім',
  'page.fallbackEyebrowRender': 'Ғимарат · 3D көрсету',
  'page.fallbackEyebrowSchematic': 'Ғимарат · 2D схема',
  'page.fallbackMissingBody':
    'Ғимарат сахнасы модулі әлі бұл жинақта жоқ, сондықтан интерактивті синтетикалық кеңсе көрсетілмейді. Мұнда телеметрия мен бөлме деректері жүктелмейді.',
  'page.fallbackMissingNote':
    'Ғимарат сахнасы модулі қосылғанда, осы бетте интерактивті синтетикалық кеңсе, қабат/бөлме басқаруы және демо дәлелдер пайда болады.',
  'page.fallbackMissingSource': 'Қабық қоры · синтетикалық кеңсе жүктелмеді',
  'page.fallbackLoadErrorBody':
    'Ғимарат сахнасы модулін жүктеу мүмкін болмады, сондықтан синтетикалық кеңсе көрсетілмейді. Мұнда телеметрия мен бөлме деректері жүктелмейді.',
  'page.fallbackLoadErrorNote':
    'Қосылымды тексеріп, бетті қайта жүктеңіз; жұмыс кеңістігінің қалған бөлігі жұмыс істейді.',
  'page.fallbackLoadErrorSource': 'Қабық қоры · модуль жүктелмеді',
  'page.fallbackInvalidBody':
    'Ғимарат сахнасы модулі бар, бірақ күтілетін сахна интерфейсін ұсынбады, сондықтан синтетикалық кеңсе көрсетілмейді.',
  'page.fallbackInvalidNote': 'Мұнда телеметрия мен бөлме деректері жүктелмейді.',
  'page.fallbackInvalidSource': 'Қабық қоры · үйлесімсіз модуль',
  'page.fallbackRenderBody':
    'Синтетикалық кеңсе сахнасы бұл браузерде іске қосылмады, әдетте WebGL өшірілген немесе қолдау көрсетілмейді. Жұмыс кеңістігі, журнал импорты және AI құралдары әлі жұмыс істейді.',
  'page.fallbackRenderNote':
    'Браузерде WebGL немесе аппараттық жеделдетуді қосып, кеңсені қайта көру үшін бетті жаңартыңыз.',
  'page.fallbackRenderSource': 'Қабық қоры · 3D сахна іске қосылмады',
  'page.fallbackSchematicBody':
    '2D схема бұл браузерде іске қосылмады. Жұмыс кеңістігі, журнал импорты және AI құралдары әлі жұмыс істейді.',
  'page.fallbackSchematicNote':
    'Синтетикалық кеңсені қайта көру үшін бетті жаңартыңыз немесе жұмыс кеңістігіне оралыңыз.',
  'page.fallbackSchematicSource': 'Қабық қоры · 2D схема іске қосылмады',
  'page.renderLinksAria': 'Қолжетімді бөлімдер',
  'page.renderLinkLogsDesc': 'Жергілікті журнал файлдарын импорттау',
  'page.renderLinkAiDesc': 'AI талдауы, дағдылар және MCP',
  'page.pickNotListed': 'Ғимарат моделінде жоқ',
  'page.pickTarget': 'Нысана',
  'page.pickUnknown': 'Белгісіз',
  'notice.chunkText':
    'Міндетті емес 3D ғимарат жүктемесі сәтсіз аяқталды. 2D қабат жоспары дербес жұмыс істейді; 3D жүктемесін өз қалауыңызбен қайталаңыз.',
  'notice.missingText':
    'Бұл жинақта міндетті емес 3D ғимарат модулі жоқ. Оның орнына 2D қабат жоспары көрсетіледі.',
  'notice.invalidText':
    'Міндетті емес 3D ғимарат модулі күтілетін сахна интерфейсін ұсынбады. Оның орнына 2D қабат жоспары көрсетіледі.',
  'notice.stillErrorText':
    'Міндетті емес 3D ғимарат жүктемесі әлі қолжетімсіз. 2D қабат жоспары жұмысын жалғастырады.',

  'floor.backTo': 'Шолудан шығып, {floor} қабатына оралу',
  'floor.noPrev': 'Алдыңғы қабат жоқ',
  'floor.prev': 'Алдыңғы қабат: {label}',
  'floor.noNext': 'Келесі қабат жоқ',
  'floor.next': 'Келесі қабат: {label}',
  'floor.overviewAnnounce': 'Шолу: бүкіл ғимарат.',
  'floor.viewAnnounce': 'Көрініс: {context}.',
  'floor.switchFailed': 'Көріністі ауыстыру мүмкін болмады.',

  'discovery.help':
    'Нәтижелерді сүзу үшін жазыңыз. Төмен көрсеткі нәтижелерге өтеді, жоғары және төмен көрсеткілер арасында жылжиды, Enter ашады, Escape тазалайды.',
  'discovery.filterFloors': 'Қабаттар',
  'discovery.filterRooms': 'Бөлмелер',
  'discovery.filterDevices': 'Құрылғылар',
  'discovery.resultsAria': 'Іздеу нәтижелері',
  'discovery.noMatch': '«{query}» бойынша сәйкестік жоқ. Қысқарақ атау көріңіз.',
  'discovery.noMatchFiltered':
    '«{query}» бойынша осы сүзгілермен сәйкестік жоқ. Қысқарақ атау көріңіз немесе сүзгілерді қалпына келтіріңіз.',
  'discovery.emptyKind': 'Көрсетуге «{kind}» жоқ. Сүзгілерді қалпына келтіріңіз.',
  'discovery.emptyKindOnFloor': '{floor} қабатында «{kind}» жоқ. Сүзгілерді қалпына келтіріңіз.',
  'discovery.kindPluralFloor': 'қабаттар',
  'discovery.kindPluralRoom': 'бөлмелер',
  'discovery.kindPluralDevice': 'құрылғылар',
  'discovery.kindPluralEntry': 'жазбалар',
  'discovery.searchCleared': 'Іздеу тазаланды.',
  'discovery.noMatches': 'Сәйкестік жоқ.',
  'discovery.showingAll': 'Барлық нәтижелер көрсетілді: {results}.',
  'discovery.showingFirst': 'Барлығы: {results}. Алғашқы {shown} көрсетілді.',
  'discovery.summaryShowing': '{shown} / {total} нәтиже көрсетілді',
  'discovery.summaryNoMatches': 'Сәйкестік жоқ',
  'discovery.showAll': 'Барлық нәтижелерді көрсету ({total})',
  'discovery.openFailed': '{title} ашу мүмкін болмады.',
  'discovery.unavailable': '{kind} {title} бұл сахна жинағында қолжетімсіз.',
  'discovery.openedDevice': '{context} ішінде {title} құрылғысы ашылды.',
  'discovery.openedEntry': 'Ашылды: {kind} {title}.',
  'discovery.quickRooms': 'Осы қабаттағы бөлмелер',
  'discovery.quickDevices': 'Осы бөлмедегі құрылғылар',
  'discovery.quickMore': '+{count} тағы — іздеуді нақтылаңыз.',
  'discovery.filtersCleared': 'Сүзгілер тазаланды.',

  'count.events': { one: '{count} оқиға', other: '{count} оқиға' },
  'count.results': { one: '{count} нәтиже', other: '{count} нәтиже' },

  'schematics.planAria':
    'Ойдан шығарылған {model} нысанының {floor} қабатының схемалық жоспары. {rooms}, {devices}. Ойдан шығарылған демонстрациялық геометрия, нақты нысан жоспары емес.',
  'schematics.onRoute': 'Синтетикалық маршрутта',
  'schematics.noFloors': 'Модельде қабаттар көрсетілмеген.',
  'schematics.directoryAria': 'Қабаттар каталогы',
  'schematics.overviewEyebrow': 'Бүкіл ғимарат · қабаттар каталогы',
  'schematics.overviewLead':
    'Схемалық жоспарын ашу үшін қабатты таңдаңыз. Бұл қабаттар каталогы, фасад сызбасы емес.',
  'schematics.chooseRoom': 'Құрылғыларын көру үшін жоғарыдан бөлмені таңдаңыз.',
  'schematics.roomEmpty': 'Бұл бөлмеде модельде құрылғы жоқ.',
  'schematics.planSectionAria': 'Схемалық қабат жоспары',
  'schematics.planEyebrow': '2D қабат жоспары · синтетикалық схема',
  'schematics.planLead':
    'Демо-модельдегі ойдан шығарылған демонстрациялық геометрия — нақты нысан жоспары, желі немесе телеметрия емес.',
  'schematics.exportHint':
    'Басып шығаруға дайын жергілікті SVG · тек ойдан шығарылған синтетикалық қабат · идентификаторлар мен тікелей деректер жоқ',
  'schematics.pickerAria': 'Қабат жоспарынан таңдау',
  'schematics.roomsOn': '{floor} қабатындағы бөлмелер',
  'schematics.devicesIn': '{room} ішіндегі құрылғылар',
  'schematics.devicesOn': '{floor} қабатындағы құрылғылар',
  'schematics.routeScopeFloor': '{floor} қабатында',
  'schematics.routeScopeDirectory': 'қабаттар каталогында',
  'schematics.selectFloorCable':
    'Бейнеленген кабельді көру үшін қабатты таңдаңыз. Каталогта маршрут салынбайды.',
  'schematics.continuationUp': 'Тік баған арқылы жоғары қарай {floor} қабатына дейін жалғасады',
  'schematics.continuationDown': 'Тік баған арқылы төмен қарай {floor} қабатына дейін жалғасады',
  'schematics.continuationTo': 'Тік баған арқылы {floor} қабатына дейін жалғасады',
  'schematics.continuationFromTo': 'Тік баған арқылы {from} қабатынан {to} қабатына дейін жалғасады',
  'schematics.continuationArrives': 'Тік баған арқылы {floor} қабатынан келеді',
  'schematics.continuationSuffix':
    'Қабаттар арасындағы жалғасу тек мәтінмен көрсетіледі; қабаттар арасында кабель ойдан шығарылмайды.',
  'schematics.routeNoDevice':
    '{floor} қабатында бұл фикстуралық маршруттың құрылғысы немесе бейнеленген кабелі жоқ.',
  'schematics.routeNoSegment':
    '{floor} қабатында деңгейлік кабель сегменті салынбаған. Жалғасуын немесе ауысу ретін бақылаңыз.',
  'schematics.routePanelAria': 'Синтетикалық маршрут легендасы және ауысу реті',
  'schematics.illustrativeCable': 'Кабельдің иллюстративті проекциясы {scope}',
  'schematics.routeNote':
    'Тек синтетикалық демо фикстура — бақыланатын телеметрия емес және себептік жол емес. Тек тексерілген бейнеленген кабель сегменті салынады.',
  'schematics.hopsTitle': 'Иллюстративті ауысу реті',
  'schematics.hopsSub': 'синтетикалық фикстура · бақыланбайды',
  'schematics.hostAria':
    'Ойдан шығарылған {model} нысанының 2D схемасы. {context}. Нысананы таңдау үшін қабат, бөлме және құрылғы элементтерін пайдаланыңыз.',
  'schematics.contextDirectory': 'Бүкіл ғимараттың қабаттар каталогы',
  'schematics.exportNoFloor': 'Экспорттау үшін қабатты таңдаңыз. Ештеңе жүктелмеді.',
  'schematics.exportChanged':
    'Экспортқа дейін қабат көрінісі өзгерді. Ештеңе жүктелмеді.',
  'schematics.exportSaveFailed':
    'Синтетикалық қабат SVG сақтау мүмкін болмады. Ештеңе жүктелмеді.',
};

export const BUILDING_MESSAGES: Readonly<Record<Locale, Record<BuildingMessageKey, Message>>> = {
  en: buildingEn,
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

/** Building-local message lookup with EN fallback and Intl plurals. */
export function buildingT(
  key: BuildingMessageKey,
  params?: MessageParams,
  locale: Locale = getLocale(),
): string {
  const active: Locale = locale === 'ru' || locale === 'kk' ? locale : 'en';
  const message = BUILDING_MESSAGES[active][key] ?? buildingEn[key];
  if (!isPlural(message)) return interpolate(message, params, active);
  const count = countOf(params);
  const form =
    count === null
      ? message.other
      : message[new Intl.PluralRules(active).select(count) as PluralCategory] ?? message.other;
  return interpolate(form, params, active);
}

export type BuildingCountUnit = 'floor' | 'room' | 'device' | 'event' | 'result';

/** Locale-aware count phrase for shared building units and building-local event/result units. */
export function buildingCount(
  unit: BuildingCountUnit,
  count: number,
  locale: Locale = getLocale(),
): string {
  if (unit === 'event') return buildingT('count.events', { count }, locale);
  if (unit === 'result') return buildingT('count.results', { count }, locale);
  const key: 'building.floorsCount' | 'building.roomsCount' | 'building.devicesCount' =
    unit === 'floor'
      ? 'building.floorsCount'
      : unit === 'room'
        ? 'building.roomsCount'
        : 'building.devicesCount';
  return translate(locale, key, { count });
}

/** Generic floor/view label: whole-building is localized, floor and room names stay raw. */
export function buildingViewCopy(
  view: BuildingView,
  model: BuildingModel,
  locale: Locale = getLocale(),
): string {
  if (view.kind === 'building') return translate(locale, 'building.wholeBuilding');
  return viewLabel(view, model);
}

/** Localized pick text; only generic kind/fallback labels are translated, names stay raw. */
export function buildingPickCopy(
  pick: BuildingPick,
  model: BuildingModel,
  locale: Locale = getLocale(),
): PickDescription {
  const desc = describePick(pick, model);
  let kindLabel = desc.kindLabel;
  if (pick.kind === 'floor') kindLabel = translate(locale, 'building.kindFloor');
  else if (pick.kind === 'room') kindLabel = translate(locale, 'building.kindRoom');
  else if (pick.kind === 'device' && desc.view === null) kindLabel = translate(locale, 'building.kindDevice');
  else if (desc.kindLabel === 'Target') kindLabel = buildingT('page.pickTarget', undefined, locale);
  let context = desc.context;
  if (pick.kind === 'floor') {
    if (context === 'Floor') context = translate(locale, 'building.kindFloor');
    else if (/^\d+ rooms?$/.test(context)) {
      const rooms = Number(context.split(/\s/)[0]);
      context = buildingCount('room', rooms, locale);
    }
  } else if (pick.kind === 'device' && context === 'Not listed in the building model') {
    context = buildingT('page.pickNotListed', undefined, locale);
  }
  let title = desc.title;
  if (pick.kind === 'device' && desc.view === null && title === pick.deviceId) title = desc.title;
  if (!pick.deviceId && !pick.roomId && !pick.floorId && title === 'Unknown') {
    title = buildingT('page.pickUnknown', undefined, locale);
  }
  return { ...desc, kindLabel, title, context };
}

/** Localized fallback copy for the building page's load/render/schematic error states. */
export interface LocalizedBuildingFallback {
  eyebrow: string;
  title: string;
  body: string;
  note: string;
  source: string;
}

export function buildingFallback(
  kind: BuildingFallbackKind,
  locale: Locale = getLocale(),
): LocalizedBuildingFallback {
  const titleKey = (
    {
      missing: 'building.fallbackMissingTitle',
      'load-error': 'building.fallbackLoadErrorTitle',
      invalid: 'building.fallbackInvalidTitle',
      'render-error': 'building.fallbackRenderTitle',
      'schematic-error': 'building.fallbackSchematicTitle',
    } as const
  )[kind];
  const eyebrowKey = (
    {
      missing: 'page.fallbackEyebrowDemo',
      'load-error': 'page.fallbackEyebrowDemo',
      invalid: 'page.fallbackEyebrowDemo',
      'render-error': 'page.fallbackEyebrowRender',
      'schematic-error': 'page.fallbackEyebrowSchematic',
    } as const
  )[kind];
  const prefix = (
    {
      missing: 'Missing',
      'load-error': 'LoadError',
      invalid: 'Invalid',
      'render-error': 'Render',
      'schematic-error': 'Schematic',
    } as const
  )[kind];
  const bodyKey = `page.fallback${prefix}Body` as BuildingMessageKey;
  const noteKey = `page.fallback${prefix}Note` as BuildingMessageKey;
  const sourceKey = `page.fallback${prefix}Source` as BuildingMessageKey;
  return {
    eyebrow: buildingT(eyebrowKey, undefined, locale),
    title: translate(locale, titleKey),
    body: buildingT(bodyKey, undefined, locale),
    note: buildingT(noteKey, undefined, locale),
    source: buildingT(sourceKey, undefined, locale),
  };
}

const KNOWN_SEVERITIES = new Set(['critical', 'high', 'medium', 'low', 'info']);

/** Known severities use the shared severity labels; raw unknown values stay untouched. */
export function buildingSeverityLabel(severity: unknown, locale: Locale = getLocale()): string {
  const raw = typeof severity === 'string' ? severity.trim() : '';
  if (KNOWN_SEVERITIES.has(raw)) return translate(locale, `severity.${raw}` as MessageKey);
  return typeof severity === 'string' ? severity : raw;
}

/** Generic synthetic-event fallback label only when the fixture itself has no label field. */
export function buildingEventLabel(
  raw: unknown,
  label: string,
  index: number,
  locale: Locale = getLocale(),
): string {
  if (typeof raw === 'string' && raw.trim() === label) return label;
  if (isRecord(raw)) {
    const hasOwnLabel = ['label', 'title', 'name', 'type', 'kind', 'eventType', 'event_type', 'summary', 'description'].some(
      (key) => typeof raw[key] === 'string' && (raw[key] as string).trim() !== '',
    );
    if (hasOwnLabel) return label;
  }
  return buildingT('page.syntheticEvent', { number: index + 1 }, locale);
}
