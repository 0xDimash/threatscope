/**
 * Isolated Logs-page strings and presentation helpers.
 *
 * Shared shell/log keys stay in `../i18n`; these local dictionaries cover copy specific to the
 * local log-review workflow without changing the shared dictionaries. Keep EN/RU/KK keys and
 * placeholders in sync. Imported record fields, raw values, parser output, export schema and
 * filename stay untouched; only fixed presentation labels are translated here.
 */
import {
  formatNumber,
  getLocale,
  isLocale,
  translate,
  type Locale,
  type Message,
  type MessageParams,
} from '../i18n';
import type { EventType, ImportFailure } from './types';

export const logEn = {
  'log.fileHint': 'UTF-8 text · up to 2 MiB · filenames are never shown or kept.',
  'log.idleStatus': 'Choose a file or load the synthetic sample.',
  'log.cancelRead': 'Cancel read',
  'log.stepsLabel': 'Import steps',
  'log.stepSource': 'Source',
  'log.stepReview': 'Review',
  'log.stepExport': 'Counts-only',
  'log.guideNormalized':
    'A JSON array, a single object, or JSON Lines (one object per line). Needs ts, type, severity, src and dst. Time zones are required; unknown types or severities are shown as Other / info.',
  'log.guideSuricata':
    'Only event_type "alert" records become rows. flow, dns, http and stats context is counted as skipped, never as a detection. Alert levels 1, 2 and 3 map to high, medium and low; every other level is shown as info, attributed to the source.',
  'log.guideZeek':
    'Classic #fields notice TSV only — conn/dns logs and Zeek JSON are not supported. Notice names use the same allowlisted rules as the local parser; unclassified notices show as Other / info.',
  'log.guideSyslog':
    'Version 1 header with a timestamp and explicit time zone. PRI is a log level, not an attack severity: records show as info / Other and message text is never displayed. RFC 3164 is rejected because it has no year or time zone.',
  'log.guideLimits':
    'Limits: 2 MiB, 5,000 records and 16,384 characters per line. CSV is not supported. Nothing is uploaded, saved, or sent to the live scene, risk scores, or a backend. The sample button loads fictional RFC 5737 demo records. Message text, signatures, metadata and descriptions are never shown. Records are kept only in this tab, are not written to storage, and are cleared by Discard or when you leave this page.',
  'log.resultsLabel': 'Import review',
  'log.errorLabel': 'Import error',
  'log.statsLabel': 'Import summary',
  'log.countsLabel': 'Import counts',
  'log.exportCopy':
    'Counts-only JSON download — all unique records, not just this filter or page. No raw records, hosts, IPs, asset names, filenames, paths or times. Aggregated counts can still be sensitive.',
  'log.exportHint': 'Fixed filename: {filename} · created locally in this tab.',
  'log.statRecords': 'Records',
  'log.statUnique': 'Unique records',
  'log.statDuplicates': 'Duplicates',
  'log.statSkipped': 'Skipped',
  'log.statInvalid': 'Invalid',
  'log.breakdownSeverity': 'Unique records by severity',
  'log.breakdownTypes': 'Event types',
  'log.breakdownLinks': 'Local asset links',
  'log.formatLabel': 'Format: {formats}',
  'log.row': 'Row {row}',
  'log.sensor': 'Sensor: {sensor}',
  'log.logLevel': 'Log level: {level}',
  'log.matchedBy': 'Matched by {basis}',
  'log.ambiguous': 'Ambiguous ({count})',
  'log.candidates': 'Candidates: {list}',
  'log.notStated': 'Not stated',
  'log.unmapped': 'Unmapped',
  'log.noAddress': 'No address in this record',
  'log.noExactMatch': 'No exact local asset match',
  'log.basisId': 'asset ID',
  'log.basisIp': 'IP address',
  'log.basisInterface': 'interface IP',
  'log.basisName': 'name / hostname',
  'log.severityAll': 'All source severities',
  'log.matchAll': 'All asset links',
  'log.matchMatched': 'Matched asset',
  'log.matchAmbiguous': 'Ambiguous match',
  'log.matchUnmapped': 'Unmapped / not stated',
  'log.allEventTypes': 'All event types',
  'log.allFormats': 'All formats',
  'log.sharedContext': 'Shared by all shown rows: {items}',
  'log.showingZero': 'Showing 0 of 0 matching ({total} total)',
  'log.showingMatching': 'Showing {start}–{end} of {matching} matching ({total} total)',
  'log.paginationTop': 'Pagination top',
  'log.paginationBottom': 'Pagination bottom',
  'log.previousPage': 'Previous page ({side})',
  'log.nextPage': 'Next page ({side})',
  'log.sideTop': 'top',
  'log.sideBottom': 'bottom',
  'log.tableWrapLabel': 'Imported records with local asset links',
  'log.tableCaption': 'Unique imported records with local asset links',
  'log.skippedPrefix': 'Skipped {count}: ',
  'log.inventoryEmpty':
    'No local asset inventory was available, so every endpoint is shown as unmapped.',
  'log.issuesMore':
    'Showing the first {shown} of {total} invalid rows. The count above is complete.',
  'log.emptyNoImportPlain': 'Nothing was imported from this file.',
  'log.summaryReady': 'Review ready: {parts}. Nothing was ingested.',
  'log.countDuplicate': { one: '{count} duplicate', other: '{count} duplicates' },
  'log.countSkipped': '{count} skipped',
  'log.countInvalid': '{count} invalid',

  'log.type.recon': 'Reconnaissance',
  'log.type.port_scan': 'Port scan',
  'log.type.phishing': 'Phishing',
  'log.type.credential_attack': 'Credential attack',
  'log.type.c2_beacon': 'C2 beacon',
  'log.type.malware': 'Malware',
  'log.type.lateral_movement': 'Lateral movement',
  'log.type.ddos': 'DDoS',
  'log.type.web_attack': 'Web attack',
  'log.type.defacement': 'Defacement',
  'log.type.data_exfiltration': 'Data exfiltration',
  'log.type.ransomware': 'Ransomware',
  'log.type.scada_intrusion': 'SCADA intrusion',
  'log.type.cctv_breach': 'CCTV breach',
  'log.type.policy_violation': 'Policy violation',
  'log.type.anomaly': 'Anomaly',
  'log.type.other': 'Other',

  'log.typeBasisContract': 'Contract event type · source-reported',
  'log.typeBasisUnlisted': 'Unlisted event type — shown as Other',
  'log.typeBasisSuricataCategory': 'Suricata alert category · source-reported',
  'log.typeBasisSuricataUnlisted': 'Unlisted alert category — shown as Other',
  'log.typeBasisSuricataNone': 'No alert category — shown as Other',
  'log.typeBasisZeek': 'Zeek notice rule · source-reported',
  'log.typeBasisZeekUnclassified': 'Unclassified Zeek notice — shown as Other',
  'log.typeBasisSyslog': 'Unclassified syslog entry — shown as Other',
  'log.sevBasisContract': 'Contract severity · source-reported',
  'log.sevBasisUnlisted': 'Unlisted severity — shown as info',
  'log.sevBasisSuricataLevel': 'Suricata alert level {level} · source-reported',
  'log.sevBasisSuricataLevelInfo':
    'Suricata alert level {level} · source-reported, shown as info',
  'log.sevBasisSuricataNone': 'No usable source-reported Suricata level — shown as info',
  'log.sevBasisZeek': 'Zeek notice rule · source-reported',
  'log.sevBasisZeekNone': 'No Zeek notice rule — shown as info',
  'log.sevBasisSyslogNone':
    'Syslog log level not stated — shown as info, not an attack severity',
  'log.sevBasisSyslogLevel': 'Syslog log level {level} · not an attack severity',
  'log.skippedSuricataNonAlert': 'Non-alert Suricata record (flow/context ignored)',

  'log.failureEmpty': 'The file is empty. Nothing was imported.',
  'log.failureJsonInput':
    'The file does not contain a JSON array, object, or JSON lines. Nothing was imported.',
  'log.failureJsonArray': 'The JSON array could not be parsed. Nothing was imported.',
  'log.failureJsonObject': 'The JSON object could not be parsed. Nothing was imported.',
  'log.failureJsonEmpty': 'The JSON array contains no records. Nothing was imported.',
  'log.failureJsonShape': 'The JSON document must be an object or an array of objects.',
  'log.failureTooMany': 'The file has more than 5,000 records. Nothing was imported.',
  'log.failureLineTooLong':
    'Line {line} is longer than the 16,384-character limit. Nothing was imported.',
  'log.failureBinaryNul': 'The file contains binary data or NUL bytes and was not imported.',
  'log.failureBinaryControl':
    'The file contains binary data or control characters and was not imported.',
  'log.failureEncoding': 'The file is not valid UTF-8 text and was not imported.',
  'log.failureZeekSeparator':
    'The Zeek #separator directive is not valid. Nothing was imported.',
  'log.failureZeekSeparatorChange':
    'The Zeek file changes #separator between concatenated logs. Nothing was imported.',
  'log.failureZeekFieldsDup':
    'The Zeek #fields header contains duplicate field names. Nothing was imported.',
  'log.failureZeekFieldsChange':
    'The Zeek file changes #fields between concatenated logs. Nothing was imported.',
  'log.failureZeekPathChange':
    'The Zeek file changes #path between concatenated logs. Nothing was imported.',
  'log.failureZeekDataBeforeFields':
    'The Zeek file contains data before a valid #fields header. Nothing was imported.',
  'log.failureZeekNeedsFields':
    'Only Zeek notice.log TSV with a #fields header is supported. Nothing was imported.',
  'log.failureZeekOnlyNotice':
    'Only Zeek notice.log TSV is supported; other Zeek log paths are not imported.',
  'log.failureZeekNeedsColumns':
    'Only Zeek notice.log TSV with ts and note columns is supported. Nothing was imported.',
  'log.failureZeekEmpty': 'The Zeek file contains no notice records. Nothing was imported.',
  'log.failureUnsupportedFormat': 'Unrecognized text format. Nothing was imported.',
  'log.failureCsv': 'CSV is not supported. Nothing was imported.',
  'log.failureSelectedFormat': 'The selected format is not supported. Nothing was imported.',
  'log.failureRfc3164':
    'RFC 3164 syslog is not supported because it has no year or time zone. Nothing was imported.',
  'log.failureParse': 'The file could not be parsed. Nothing was imported.',
  'log.guidanceFormats':
    'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog.',
  'log.guidanceFormatsNoCsv':
    'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog. CSV is not supported.',
  'log.guidanceRfc5424':
    'Export RFC 5424 syslog (which includes a year and an explicit time zone) or use normalized JSON.',

  'log.issueTimestampMissingOrText': 'Timestamp is missing or not text.',
  'log.issueTimestampMissing': 'Timestamp is missing.',
  'log.issueTimestampZone': 'Timestamp must include a time zone.',
  'log.issueTimestampInvalid': 'Timestamp is not a valid ISO-8601 date and time.',
  'log.issueTimestampDateRange': 'Timestamp date components are out of range.',
  'log.issueTimestampTimeRange': 'Timestamp time components are out of range.',
  'log.issueTimestampOffsetRange': 'Timestamp time zone offset is out of range.',
  'log.issueTimestampRange': 'Timestamp is out of range.',
  'log.issueZeekTimestampMissing': 'Zeek timestamp is missing.',
  'log.issueZeekTimestampInvalid': 'Zeek timestamp is not a valid epoch time.',
  'log.issueZeekTimestampRange': 'Zeek timestamp is out of range.',
  'log.issueEventTypeText': 'Event type must be text.',
  'log.issueSeverityText': 'Severity must be text.',
  'log.issueTooDeep': 'Record is too deeply nested to compare.',
  'log.issueSourceEndpoint': 'Source endpoint is missing or not an object.',
  'log.issueDestinationEndpoint': 'Destination endpoint is missing or not an object.',
  'log.issueSourceIp': 'Source IP is not a valid IP address.',
  'log.issueDestinationIp': 'Destination IP is not a valid IP address.',
  'log.issueSourceHost': 'Source host is not a valid host name.',
  'log.issueDestinationHost': 'Destination host is not a valid host name.',
  'log.issueAssetRef': 'Asset reference must be text or null.',
  'log.issueSuricataEventType': 'Suricata record is missing event_type.',
  'log.issueSuricataAlert': 'Suricata alert object is missing.',
  'log.issueSuricataSourceIp': 'Suricata source IP is not a valid IP address.',
  'log.issueSuricataDestinationIp': 'Suricata destination IP is not a valid IP address.',
  'log.issueNotJsonObject': 'Record is not a JSON object.',
  'log.issueLineNotJsonObject': 'Line is not a JSON object.',
  'log.issueMalformedJsonLine': 'Malformed JSON line.',
  'log.issueZeekColumns': 'Zeek row does not match the #fields column count.',
  'log.issueZeekSourceIp': 'Zeek source address is not a valid IP address.',
  'log.issueZeekDestinationIp': 'Zeek destination address is not a valid IP address.',
  'log.issueSyslogStructured': 'Syslog structured data is malformed.',
  'log.issueSyslogPriorityMalformed': 'Syslog priority is malformed.',
  'log.issueSyslogPriorityRange': 'Syslog priority must be a number from 0 to 191.',
  'log.issueSyslogNotRfc5424': 'Syslog line is not a valid RFC 5424 message.',
  'log.issueSyslogVersion':
    'Unsupported syslog version; only RFC 5424 version 1 is supported.',
  'log.issueSyslogUnparsed': 'Syslog line could not be parsed.',
  'log.issueSyslogTimestampMissing': 'Syslog timestamp is missing.',
  'log.issueSyslogHostname': 'Syslog hostname is not valid.',
  'log.issueRfc3164Line':
    'RFC 3164 syslog has no year or time zone; export RFC 5424 or normalized JSON.',
} as const satisfies Record<string, Message>;

export type LogMessageKey = keyof typeof logEn & string;

export const logRu: Record<LogMessageKey, Message> = {
  'log.fileHint': 'Текст UTF-8 · до 2 МиБ · имена файлов не показываются и не сохраняются.',
  'log.idleStatus': 'Выберите файл или загрузите синтетический образец.',
  'log.cancelRead': 'Отменить чтение',
  'log.stepsLabel': 'Этапы импорта',
  'log.stepSource': 'Источник',
  'log.stepReview': 'Проверка',
  'log.stepExport': 'Только счётчики',
  'log.guideNormalized':
    'Массив JSON, один объект или JSON Lines (по одному объекту в строке). Нужны поля ts, type, severity, src и dst. Часовой пояс обязателен; неизвестные типы и уровни серьёзности показываются как «Другое» / «Инфо».',
  'log.guideSuricata':
    'Строками становятся только записи event_type "alert". Контекст flow, dns, http и stats учитывается как пропущенный, но не как обнаружение. Уровни оповещений 1, 2 и 3 соответствуют высокой, средней и низкой серьёзности; остальные уровни показываются как «Инфо» с пометкой источника.',
  'log.guideZeek':
    'Только классический TSV notice с #fields — журналы conn/dns и Zeek JSON не поддерживаются. Имена notice обрабатываются тем же разрешённым списком правил, что и в локальном парсере; нераспознанные notice показываются как «Другое» / «Инфо».',
  'log.guideSyslog':
    'Заголовок версии 1 с меткой времени и явным часовым поясом. PRI — это уровень журнала, а не серьёзность атаки: записи показываются как «Инфо» / «Другое», а текст сообщения никогда не отображается. RFC 3164 отклоняется, потому что в нём нет года и часового пояса.',
  'log.guideLimits':
    'Ограничения: 2 МиБ, 5 000 записей и 16 384 символа в строке. CSV не поддерживается. Ничего не загружается, не сохраняется и не отправляется в живую сцену, оценки риска или бэкенд. Кнопка образца загружает вымышленные демо-записи RFC 5737. Текст сообщений, сигнатуры, метаданные и описания никогда не показываются. Записи хранятся только в этой вкладке, не записываются в хранилище и очищаются кнопкой «Сбросить результаты» или при уходе со страницы.',
  'log.resultsLabel': 'Просмотр импорта',
  'log.errorLabel': 'Ошибка импорта',
  'log.statsLabel': 'Сводка импорта',
  'log.countsLabel': 'Количество записей',
  'log.exportCopy':
    'Скачивание JSON только со счётчиками — по всем уникальным записям, а не только по текущему фильтру или странице. Без исходных записей, хостов, IP, имён активов, имён файлов, путей и времени. Агрегированные счётчики всё равно могут быть чувствительными.',
  'log.exportHint': 'Фиксированное имя файла: {filename} · создаётся локально в этой вкладке.',
  'log.statRecords': 'Записи',
  'log.statUnique': 'Уникальные записи',
  'log.statDuplicates': 'Дубликаты',
  'log.statSkipped': 'Пропущено',
  'log.statInvalid': 'Некорректно',
  'log.breakdownSeverity': 'Уникальные записи по серьёзности',
  'log.breakdownTypes': 'Типы событий',
  'log.breakdownLinks': 'Связи с локальными активами',
  'log.formatLabel': 'Формат: {formats}',
  'log.row': 'Строка {row}',
  'log.sensor': 'Сенсор: {sensor}',
  'log.logLevel': 'Уровень журнала: {level}',
  'log.matchedBy': 'Сопоставлено по: {basis}',
  'log.ambiguous': 'Неоднозначно ({count})',
  'log.candidates': 'Кандидаты: {list}',
  'log.notStated': 'Не указано',
  'log.unmapped': 'Не сопоставлено',
  'log.noAddress': 'В этой записи нет адреса',
  'log.noExactMatch': 'Нет точного совпадения с локальным активом',
  'log.basisId': 'ID актива',
  'log.basisIp': 'IP-адрес',
  'log.basisInterface': 'IP интерфейса',
  'log.basisName': 'имя / хост',
  'log.severityAll': 'Все уровни серьёзности источника',
  'log.matchAll': 'Все связи с активами',
  'log.matchMatched': 'Связано с активом',
  'log.matchAmbiguous': 'Неоднозначное совпадение',
  'log.matchUnmapped': 'Не сопоставлено / не указано',
  'log.allEventTypes': 'Все типы событий',
  'log.allFormats': 'Все форматы',
  'log.sharedContext': 'Общее для всех показанных строк: {items}',
  'log.showingZero': 'Показано 0 из 0 совпадений (всего {total})',
  'log.showingMatching': 'Показано {start}–{end}; совпадений: {matching} (всего {total})',
  'log.paginationTop': 'Навигация по страницам сверху',
  'log.paginationBottom': 'Навигация по страницам снизу',
  'log.previousPage': 'Предыдущая страница ({side})',
  'log.nextPage': 'Следующая страница ({side})',
  'log.sideTop': 'верх',
  'log.sideBottom': 'низ',
  'log.tableWrapLabel': 'Импортированные записи со связями с локальными активами',
  'log.tableCaption': 'Уникальные импортированные записи со связями с локальными активами',
  'log.skippedPrefix': 'Пропущено {count}: ',
  'log.inventoryEmpty':
    'Локальный реестр активов недоступен, поэтому все конечные точки показаны как не сопоставленные.',
  'log.issuesMore': 'Показаны первые {shown} из {total} некорректных строк. Счётчик выше полный.',
  'log.emptyNoImportPlain': 'Из этого файла ничего не импортировано.',
  'log.summaryReady': 'Просмотр готов: {parts}. Ничего не принято в обработку.',
  'log.countDuplicate': {
    one: '{count} дубликат',
    few: '{count} дубликата',
    many: '{count} дубликатов',
    other: '{count} дубликата',
  },
  'log.countSkipped': '{count} пропущено',
  'log.countInvalid': '{count} некорректно',

  'log.type.recon': 'Разведка',
  'log.type.port_scan': 'Сканирование портов',
  'log.type.phishing': 'Фишинг',
  'log.type.credential_attack': 'Атака на учётные данные',
  'log.type.c2_beacon': 'C2-маяк',
  'log.type.malware': 'Вредоносное ПО',
  'log.type.lateral_movement': 'Горизонтальное перемещение',
  'log.type.ddos': 'DDoS',
  'log.type.web_attack': 'Веб-атака',
  'log.type.defacement': 'Дефейс',
  'log.type.data_exfiltration': 'Утечка данных',
  'log.type.ransomware': 'Программа-вымогатель',
  'log.type.scada_intrusion': 'Вторжение в SCADA',
  'log.type.cctv_breach': 'Взлом CCTV',
  'log.type.policy_violation': 'Нарушение политики',
  'log.type.anomaly': 'Аномалия',
  'log.type.other': 'Другое',

  'log.typeBasisContract': 'Тип события из контракта · по данным источника',
  'log.typeBasisUnlisted': 'Тип события не из списка — показан как «Другое»',
  'log.typeBasisSuricataCategory': 'Категория оповещения Suricata · по данным источника',
  'log.typeBasisSuricataUnlisted': 'Категория оповещения не из списка — показана как «Другое»',
  'log.typeBasisSuricataNone': 'Нет категории оповещения — показано как «Другое»',
  'log.typeBasisZeek': 'Правило notice Zeek · по данным источника',
  'log.typeBasisZeekUnclassified': 'Нераспознанный notice Zeek — показан как «Другое»',
  'log.typeBasisSyslog': 'Нераспознанная запись syslog — показана как «Другое»',
  'log.sevBasisContract': 'Серьёзность из контракта · по данным источника',
  'log.sevBasisUnlisted': 'Серьёзность не из списка — показана как «Инфо»',
  'log.sevBasisSuricataLevel': 'Уровень оповещения Suricata {level} · по данным источника',
  'log.sevBasisSuricataLevelInfo':
    'Уровень оповещения Suricata {level} · по данным источника, показан как «Инфо»',
  'log.sevBasisSuricataNone':
    'Нет пригодного уровня Suricata от источника — показано как «Инфо»',
  'log.sevBasisZeek': 'Правило notice Zeek · по данным источника',
  'log.sevBasisZeekNone': 'Нет правила notice Zeek — показано как «Инфо»',
  'log.sevBasisSyslogNone':
    'Уровень журнала syslog не указан — показан как «Инфо», а не серьёзность атаки',
  'log.sevBasisSyslogLevel': 'Уровень журнала syslog {level} · не серьёзность атаки',
  'log.skippedSuricataNonAlert':
    'Запись Suricata не типа alert (контекст flow игнорируется)',

  'log.failureEmpty': 'Файл пуст. Ничего не импортировано.',
  'log.failureJsonInput':
    'Файл не содержит массив JSON, объект или JSON Lines. Ничего не импортировано.',
  'log.failureJsonArray': 'Не удалось разобрать массив JSON. Ничего не импортировано.',
  'log.failureJsonObject': 'Не удалось разобрать объект JSON. Ничего не импортировано.',
  'log.failureJsonEmpty': 'Массив JSON не содержит записей. Ничего не импортировано.',
  'log.failureJsonShape': 'Документ JSON должен быть объектом или массивом объектов.',
  'log.failureTooMany': 'В файле больше 5 000 записей. Ничего не импортировано.',
  'log.failureLineTooLong':
    'Строка {line} длиннее ограничения в 16 384 символа. Ничего не импортировано.',
  'log.failureBinaryNul':
    'Файл содержит двоичные данные или NUL-байты и не был импортирован.',
  'log.failureBinaryControl':
    'Файл содержит двоичные данные или управляющие символы и не был импортирован.',
  'log.failureEncoding': 'Файл не является корректным текстом UTF-8 и не был импортирован.',
  'log.failureZeekSeparator': 'Директива #separator Zeek некорректна. Ничего не импортировано.',
  'log.failureZeekSeparatorChange':
    'Файл Zeek меняет #separator между объединёнными журналами. Ничего не импортировано.',
  'log.failureZeekFieldsDup':
    'Заголовок #fields Zeek содержит повторяющиеся имена полей. Ничего не импортировано.',
  'log.failureZeekFieldsChange':
    'Файл Zeek меняет #fields между объединёнными журналами. Ничего не импортировано.',
  'log.failureZeekPathChange':
    'Файл Zeek меняет #path между объединёнными журналами. Ничего не импортировано.',
  'log.failureZeekDataBeforeFields':
    'Файл Zeek содержит данные до корректного заголовка #fields. Ничего не импортировано.',
  'log.failureZeekNeedsFields':
    'Поддерживается только TSV notice.log Zeek с заголовком #fields. Ничего не импортировано.',
  'log.failureZeekOnlyNotice':
    'Поддерживается только TSV notice.log Zeek; другие пути журналов Zeek не импортируются.',
  'log.failureZeekNeedsColumns':
    'Поддерживается только TSV notice.log Zeek со столбцами ts и note. Ничего не импортировано.',
  'log.failureZeekEmpty': 'Файл Zeek не содержит записей notice. Ничего не импортировано.',
  'log.failureUnsupportedFormat': 'Неизвестный текстовый формат. Ничего не импортировано.',
  'log.failureCsv': 'CSV не поддерживается. Ничего не импортировано.',
  'log.failureSelectedFormat': 'Выбранный формат не поддерживается. Ничего не импортировано.',
  'log.failureRfc3164':
    'Syslog RFC 3164 не поддерживается, поскольку в нём нет года и часового пояса. Ничего не импортировано.',
  'log.failureParse': 'Не удалось разобрать файл. Ничего не импортировано.',
  'log.guidanceFormats':
    'Используйте нормализованный JSON по контракту, Suricata eve.json, TSV Zeek notice.log или syslog RFC 5424.',
  'log.guidanceFormatsNoCsv':
    'Используйте нормализованный JSON по контракту, Suricata eve.json, TSV Zeek notice.log или syslog RFC 5424. CSV не поддерживается.',
  'log.guidanceRfc5424':
    'Экспортируйте syslog RFC 5424 (с годом и явным часовым поясом) или используйте нормализованный JSON.',

  'log.issueTimestampMissingOrText': 'Метка времени отсутствует или не является текстом.',
  'log.issueTimestampMissing': 'Метка времени отсутствует.',
  'log.issueTimestampZone': 'Метка времени должна содержать часовой пояс.',
  'log.issueTimestampInvalid': 'Метка времени не является корректной датой и временем ISO-8601.',
  'log.issueTimestampDateRange': 'Компоненты даты метки времени вне допустимого диапазона.',
  'log.issueTimestampTimeRange': 'Компоненты времени метки времени вне допустимого диапазона.',
  'log.issueTimestampOffsetRange': 'Смещение часового пояса метки времени вне допустимого диапазона.',
  'log.issueTimestampRange': 'Метка времени вне допустимого диапазона.',
  'log.issueZeekTimestampMissing': 'Метка времени Zeek отсутствует.',
  'log.issueZeekTimestampInvalid': 'Метка времени Zeek не является корректным временем epoch.',
  'log.issueZeekTimestampRange': 'Метка времени Zeek вне допустимого диапазона.',
  'log.issueEventTypeText': 'Тип события должен быть текстом.',
  'log.issueSeverityText': 'Серьёзность должна быть текстом.',
  'log.issueTooDeep': 'Запись слишком глубоко вложена для сравнения.',
  'log.issueSourceEndpoint': 'Исходная конечная точка отсутствует или не является объектом.',
  'log.issueDestinationEndpoint': 'Целевая конечная точка отсутствует или не является объектом.',
  'log.issueSourceIp': 'Исходный IP не является корректным IP-адресом.',
  'log.issueDestinationIp': 'Целевой IP не является корректным IP-адресом.',
  'log.issueSourceHost': 'Исходный хост не является корректным именем хоста.',
  'log.issueDestinationHost': 'Целевой хост не является корректным именем хоста.',
  'log.issueAssetRef': 'Ссылка на актив должна быть текстом или null.',
  'log.issueSuricataEventType': 'В записи Suricata отсутствует event_type.',
  'log.issueSuricataAlert': 'В записи Suricata отсутствует объект alert.',
  'log.issueSuricataSourceIp': 'Исходный IP Suricata не является корректным IP-адресом.',
  'log.issueSuricataDestinationIp': 'Целевой IP Suricata не является корректным IP-адресом.',
  'log.issueNotJsonObject': 'Запись не является объектом JSON.',
  'log.issueLineNotJsonObject': 'Строка не является объектом JSON.',
  'log.issueMalformedJsonLine': 'Некорректная строка JSON.',
  'log.issueZeekColumns': 'Строка Zeek не соответствует числу столбцов в #fields.',
  'log.issueZeekSourceIp': 'Исходный адрес Zeek не является корректным IP-адресом.',
  'log.issueZeekDestinationIp': 'Целевой адрес Zeek не является корректным IP-адресом.',
  'log.issueSyslogStructured': 'Структурированные данные syslog некорректны.',
  'log.issueSyslogPriorityMalformed': 'Приоритет syslog некорректен.',
  'log.issueSyslogPriorityRange': 'Приоритет syslog должен быть числом от 0 до 191.',
  'log.issueSyslogNotRfc5424': 'Строка syslog не является корректным сообщением RFC 5424.',
  'log.issueSyslogVersion':
    'Неподдерживаемая версия syslog; поддерживается только RFC 5424 версии 1.',
  'log.issueSyslogUnparsed': 'Не удалось разобрать строку syslog.',
  'log.issueSyslogTimestampMissing': 'В syslog отсутствует метка времени.',
  'log.issueSyslogHostname': 'Имя хоста syslog некорректно.',
  'log.issueRfc3164Line':
    'В syslog RFC 3164 нет года и часового пояса; экспортируйте RFC 5424 или нормализованный JSON.',
};

export const logKk: Record<LogMessageKey, Message> = {
  'log.fileHint':
    'UTF-8 мәтін · 2 МиБ дейін · файл атаулары ешқашан көрсетілмейді және сақталмайды.',
  'log.idleStatus': 'Файлды таңдаңыз немесе синтетикалық үлгіні жүктеңіз.',
  'log.cancelRead': 'Оқуды тоқтату',
  'log.stepsLabel': 'Импорт кезеңдері',
  'log.stepSource': 'Дереккөз',
  'log.stepReview': 'Қарау',
  'log.stepExport': 'Тек санақтар',
  'log.guideNormalized':
    'JSON массиві, бір нысан немесе JSON Lines (жол сайын бір нысан). ts, type, severity, src және dst қажет. Уақыт белдеуі міндетті; белгісіз түрлер мен ауырлық деңгейлері «Басқа» / «Ақпарат» ретінде көрсетіледі.',
  'log.guideSuricata':
    'Тек event_type "alert" жазбалары жолдарға айналады. flow, dns, http және stats контексті өткізіп жіберілген ретінде есептеледі, бірақ анықтау ретінде емес. Ескерту деңгейлері 1, 2 және 3 жоғары, орташа және төмен ауырлыққа сәйкес келеді; қалған деңгейлер дереккөзге сілтеме жасалып, «Ақпарат» ретінде көрсетіледі.',
  'log.guideZeek':
    'Тек #fields бар классикалық notice TSV қолданылады — conn/dns журналдары мен Zeek JSON қолдау көрсетілмейді. Notice атаулары жергілікті талдағыштағыдай рұқсат етілген ережелер тізімін пайдаланады; жіктелмеген notice «Басқа» / «Ақпарат» ретінде көрсетіледі.',
  'log.guideSyslog':
    'Уақыт белгісі мен анық уақыт белдеуі бар 1-нұсқа тақырыбы. PRI — журнал деңгейі, шабуыл ауырлығы емес: жазбалар «Ақпарат» / «Басқа» ретінде көрсетіледі, хабарлама мәтіні ешқашан көрсетілмейді. RFC 3164 қабылданбайды, себебі онда жыл мен уақыт белдеуі жоқ.',
  'log.guideLimits':
    'Шектеулер: 2 МиБ, 5 000 жазба және жолда 16 384 таңба. CSV қолдау көрсетілмейді. Ештеңе жүктелмейді, сақталмайды және тікелей сахнаға, тәуекел бағаларына немесе бэкендке жіберілмейді. Үлгі түймесі ойдан шығарылған RFC 5737 демо жазбаларын жүктейді. Хабарлама мәтіні, қолтаңбалар, метадеректер және сипаттамалар ешқашан көрсетілмейді. Жазбалар тек осы қойындыда сақталады, жадқа жазылмайды және «Нәтижелерді тастау» арқылы немесе беттен шыққанда тазаланады.',
  'log.resultsLabel': 'Импортты қарау',
  'log.errorLabel': 'Импорт қатесі',
  'log.statsLabel': 'Импорт қорытындысы',
  'log.countsLabel': 'Импорт саны',
  'log.exportCopy':
    'Тек санақтары бар JSON жүктеу — барлық бірегей жазбалар бойынша, тек ағымдағы сүзгі немесе бет бойынша емес. Шикі жазбалар, хосттар, IP, актив атаулары, файл атаулары, жолдар мен уақыт жоқ. Жиынтық санақтар бәрібір құпия болуы мүмкін.',
  'log.exportHint': 'Бекітілген файл атауы: {filename} · осы қойындыда жергілікті жасалады.',
  'log.statRecords': 'Жазбалар',
  'log.statUnique': 'Бірегей жазбалар',
  'log.statDuplicates': 'Қайталамалар',
  'log.statSkipped': 'Өткізілді',
  'log.statInvalid': 'Жарамсыз',
  'log.breakdownSeverity': 'Ауырлық бойынша бірегей жазбалар',
  'log.breakdownTypes': 'Оқиға түрлері',
  'log.breakdownLinks': 'Жергілікті актив байланыстары',
  'log.formatLabel': 'Формат: {formats}',
  'log.row': '{row}-жол',
  'log.sensor': 'Сенсор: {sensor}',
  'log.logLevel': 'Журнал деңгейі: {level}',
  'log.matchedBy': '{basis} бойынша сәйкестендірілді',
  'log.ambiguous': 'Екіұшты ({count})',
  'log.candidates': 'Үміткерлер: {list}',
  'log.notStated': 'Көрсетілмеген',
  'log.unmapped': 'Сәйкестендірілмеген',
  'log.noAddress': 'Бұл жазбада мекенжай жоқ',
  'log.noExactMatch': 'Жергілікті активпен нақты сәйкестік жоқ',
  'log.basisId': 'актив ID-і',
  'log.basisIp': 'IP мекенжайы',
  'log.basisInterface': 'интерфейс IP-і',
  'log.basisName': 'атауы / хост атауы',
  'log.severityAll': 'Дереккөздің барлық ауырлықтары',
  'log.matchAll': 'Барлық актив байланыстары',
  'log.matchMatched': 'Активке сәйкестендірілген',
  'log.matchAmbiguous': 'Екіұшты сәйкестік',
  'log.matchUnmapped': 'Сәйкестендірілмеген / көрсетілмеген',
  'log.allEventTypes': 'Барлық оқиға түрлері',
  'log.allFormats': 'Барлық форматтар',
  'log.sharedContext': 'Барлық көрсетілген жолдарға ортақ: {items}',
  'log.showingZero': '0-ден 0 сәйкестік көрсетілді (барлығы {total})',
  'log.showingMatching': '{start}–{end} көрсетілді, {matching} сәйкестіктен (барлығы {total})',
  'log.paginationTop': 'Жоғарғы беттер навигациясы',
  'log.paginationBottom': 'Төменгі беттер навигациясы',
  'log.previousPage': 'Алдыңғы бет ({side})',
  'log.nextPage': 'Келесі бет ({side})',
  'log.sideTop': 'жоғарғы',
  'log.sideBottom': 'төменгі',
  'log.tableWrapLabel': 'Жергілікті актив байланыстары бар импортталған жазбалар',
  'log.tableCaption': 'Жергілікті актив байланыстары бар бірегей импортталған жазбалар',
  'log.skippedPrefix': 'Өткізіп жіберілді {count}: ',
  'log.inventoryEmpty':
    'Жергілікті актив тізілімі қолжетімсіз болғандықтан, барлық соңғы нүктелер сәйкестендірілмеген болып көрсетіледі.',
  'log.issuesMore': '{total} жарамсыз жолдың алғашқы {shown} көрсетілді. Жоғарыдағы санақ толық.',
  'log.emptyNoImportPlain': 'Бұл файлдан ештеңе импортталмаған.',
  'log.summaryReady': 'Қарау дайын: {parts}. Ештеңе қабылданбады.',
  'log.countDuplicate': { one: '{count} қайталама', other: '{count} қайталама' },
  'log.countSkipped': '{count} өткізілді',
  'log.countInvalid': '{count} жарамсыз',

  'log.type.recon': 'Барлау',
  'log.type.port_scan': 'Портты сканерлеу',
  'log.type.phishing': 'Фишинг',
  'log.type.credential_attack': 'Тіркелгі деректеріне шабуыл',
  'log.type.c2_beacon': 'C2 маягы',
  'log.type.malware': 'Зиянды бағдарлама',
  'log.type.lateral_movement': 'Бүйірлік қозғалыс',
  'log.type.ddos': 'DDoS',
  'log.type.web_attack': 'Веб-шабуыл',
  'log.type.defacement': 'Дефейсмент',
  'log.type.data_exfiltration': 'Деректерді сыртқа шығару',
  'log.type.ransomware': 'Ransomware',
  'log.type.scada_intrusion': 'SCADA-ға ену',
  'log.type.cctv_breach': 'CCTV бұзу',
  'log.type.policy_violation': 'Саясатты бұзу',
  'log.type.anomaly': 'Аномалия',
  'log.type.other': 'Басқа',

  'log.typeBasisContract': 'Келісімшарт оқиға түрі · дереккөз көрсеткен',
  'log.typeBasisUnlisted': 'Тізімде жоқ оқиға түрі — «Басқа» ретінде көрсетілді',
  'log.typeBasisSuricataCategory': 'Suricata ескерту санаты · дереккөз көрсеткен',
  'log.typeBasisSuricataUnlisted': 'Тізімде жоқ ескерту санаты — «Басқа» ретінде көрсетілді',
  'log.typeBasisSuricataNone': 'Ескерту санаты жоқ — «Басқа» ретінде көрсетілді',
  'log.typeBasisZeek': 'Zeek notice ережесі · дереккөз көрсеткен',
  'log.typeBasisZeekUnclassified': 'Жіктелмеген Zeek notice — «Басқа» ретінде көрсетілді',
  'log.typeBasisSyslog': 'Жіктелмеген syslog жазбасы — «Басқа» ретінде көрсетілді',
  'log.sevBasisContract': 'Келісімшарт ауырлығы · дереккөз көрсеткен',
  'log.sevBasisUnlisted': 'Тізімде жоқ ауырлық — «Ақпарат» ретінде көрсетілді',
  'log.sevBasisSuricataLevel': 'Suricata ескерту деңгейі {level} · дереккөз көрсеткен',
  'log.sevBasisSuricataLevelInfo':
    'Suricata ескерту деңгейі {level} · дереккөз көрсеткен, «Ақпарат» ретінде көрсетілді',
  'log.sevBasisSuricataNone':
    'Дереккөздің жарамды Suricata деңгейі жоқ — «Ақпарат» ретінде көрсетілді',
  'log.sevBasisZeek': 'Zeek notice ережесі · дереккөз көрсеткен',
  'log.sevBasisZeekNone': 'Zeek notice ережесі жоқ — «Ақпарат» ретінде көрсетілді',
  'log.sevBasisSyslogNone':
    'Syslog журнал деңгейі көрсетілмеген — шабуыл ауырлығы емес, «Ақпарат» ретінде көрсетілді',
  'log.sevBasisSyslogLevel': 'Syslog журнал деңгейі {level} · шабуыл ауырлығы емес',
  'log.skippedSuricataNonAlert': 'Suricata alert емес жазбасы (flow контексті еленбейді)',

  'log.failureEmpty': 'Файл бос. Ештеңе импортталмаған.',
  'log.failureJsonInput':
    'Файлда JSON массиві, нысан немесе JSON Lines жоқ. Ештеңе импортталмаған.',
  'log.failureJsonArray': 'JSON массивін талдау мүмкін болмады. Ештеңе импортталмаған.',
  'log.failureJsonObject': 'JSON нысанын талдау мүмкін болмады. Ештеңе импортталмаған.',
  'log.failureJsonEmpty': 'JSON массивінде жазбалар жоқ. Ештеңе импортталмаған.',
  'log.failureJsonShape': 'JSON құжаты нысан немесе нысандар массиві болуы керек.',
  'log.failureTooMany': 'Файлда 5 000-нан астам жазба бар. Ештеңе импортталмаған.',
  'log.failureLineTooLong':
    '{line}-жол 16 384 таңба шегінен ұзын. Ештеңе импортталмаған.',
  'log.failureBinaryNul': 'Файлда екілік деректер немесе NUL байттары бар, импортталмады.',
  'log.failureBinaryControl':
    'Файлда екілік деректер немесе басқару таңбалары бар, импортталмады.',
  'log.failureEncoding': 'Файл жарамды UTF-8 мәтіні емес, импортталмады.',
  'log.failureZeekSeparator': 'Zeek #separator директивасы жарамсыз. Ештеңе импортталмаған.',
  'log.failureZeekSeparatorChange':
    'Zeek файлы біріктірілген журналдар арасында #separator өзгертеді. Ештеңе импортталмаған.',
  'log.failureZeekFieldsDup':
    'Zeek #fields тақырыбында қайталанатын өріс атаулары бар. Ештеңе импортталмаған.',
  'log.failureZeekFieldsChange':
    'Zeek файлы біріктірілген журналдар арасында #fields өзгертеді. Ештеңе импортталмаған.',
  'log.failureZeekPathChange':
    'Zeek файлы біріктірілген журналдар арасында #path өзгертеді. Ештеңе импортталмаған.',
  'log.failureZeekDataBeforeFields':
    'Zeek файлында жарамды #fields тақырыбына дейін деректер бар. Ештеңе импортталмаған.',
  'log.failureZeekNeedsFields':
    'Тек #fields тақырыбы бар классикалық Zeek notice.log TSV қолдау көрсетіледі. Ештеңе импортталмаған.',
  'log.failureZeekOnlyNotice':
    'Тек Zeek notice.log TSV қолдау көрсетіледі; басқа Zeek журнал жолдары импортталмайды.',
  'log.failureZeekNeedsColumns':
    'Тек ts және note бағандары бар Zeek notice.log TSV қолдау көрсетіледі. Ештеңе импортталмаған.',
  'log.failureZeekEmpty': 'Zeek файлында notice жазбалары жоқ. Ештеңе импортталмаған.',
  'log.failureUnsupportedFormat': 'Танылмаған мәтін форматы. Ештеңе импортталмаған.',
  'log.failureCsv': 'CSV қолдау көрсетілмейді. Ештеңе импортталмаған.',
  'log.failureSelectedFormat':
    'Таңдалған формат қолдау көрсетілмейді. Ештеңе импортталмаған.',
  'log.failureRfc3164':
    'RFC 3164 syslog қолданылмайды, себебі онда жыл мен уақыт белдеуі жоқ. Ештеңе импортталмаған.',
  'log.failureParse': 'Файлды талдау мүмкін болмады. Ештеңе импортталмаған.',
  'log.guidanceFormats':
    'Келісімшарт бойынша нормаланған JSON, Suricata eve.json, Zeek notice.log TSV немесе RFC 5424 syslog пайдаланыңыз.',
  'log.guidanceFormatsNoCsv':
    'Келісімшарт бойынша нормаланған JSON, Suricata eve.json, Zeek notice.log TSV немесе RFC 5424 syslog пайдаланыңыз. CSV қолдау көрсетілмейді.',
  'log.guidanceRfc5424':
    'Жыл мен анық уақыт белдеуі бар RFC 5424 syslog экспорттаңыз немесе нормаланған JSON пайдаланыңыз.',

  'log.issueTimestampMissingOrText': 'Уақыт белгісі жоқ немесе мәтін емес.',
  'log.issueTimestampMissing': 'Уақыт белгісі жоқ.',
  'log.issueTimestampZone': 'Уақыт белгісінде уақыт белдеуі болуы керек.',
  'log.issueTimestampInvalid': 'Уақыт белгісі жарамды ISO-8601 күні мен уақыты емес.',
  'log.issueTimestampDateRange': 'Уақыт белгісінің күн бөліктері рұқсат етілген диапазоннан тыс.',
  'log.issueTimestampTimeRange': 'Уақыт белгісінің уақыт бөліктері рұқсат етілген диапазоннан тыс.',
  'log.issueTimestampOffsetRange':
    'Уақыт белгісінің уақыт белдеуі ауытқуы рұқсат етілген диапазоннан тыс.',
  'log.issueTimestampRange': 'Уақыт белгісі рұқсат етілген диапазоннан тыс.',
  'log.issueZeekTimestampMissing': 'Zeek уақыт белгісі жоқ.',
  'log.issueZeekTimestampInvalid': 'Zeek уақыт белгісі жарамды epoch уақыты емес.',
  'log.issueZeekTimestampRange': 'Zeek уақыт белгісі рұқсат етілген диапазоннан тыс.',
  'log.issueEventTypeText': 'Оқиға түрі мәтін болуы керек.',
  'log.issueSeverityText': 'Ауырлық мәтін болуы керек.',
  'log.issueTooDeep': 'Жазба салыстыру үшін тым терең кірістірілген.',
  'log.issueSourceEndpoint': 'Бастапқы соңғы нүкте жоқ немесе нысан емес.',
  'log.issueDestinationEndpoint': 'Мақсатты соңғы нүкте жоқ немесе нысан емес.',
  'log.issueSourceIp': 'Бастапқы IP жарамды IP мекенжайы емес.',
  'log.issueDestinationIp': 'Мақсатты IP жарамды IP мекенжайы емес.',
  'log.issueSourceHost': 'Бастапқы хост жарамды хост атауы емес.',
  'log.issueDestinationHost': 'Мақсатты хост жарамды хост атауы емес.',
  'log.issueAssetRef': 'Актив сілтемесі мәтін немесе null болуы керек.',
  'log.issueSuricataEventType': 'Suricata жазбасында event_type жоқ.',
  'log.issueSuricataAlert': 'Suricata жазбасында alert нысаны жоқ.',
  'log.issueSuricataSourceIp': 'Suricata бастапқы IP-і жарамды IP мекенжайы емес.',
  'log.issueSuricataDestinationIp': 'Suricata мақсатты IP-і жарамды IP мекенжайы емес.',
  'log.issueNotJsonObject': 'Жазба JSON нысаны емес.',
  'log.issueLineNotJsonObject': 'Жол JSON нысаны емес.',
  'log.issueMalformedJsonLine': 'JSON жолы бұзылған.',
  'log.issueZeekColumns': 'Zeek жолы #fields бағандар санына сәйкес келмейді.',
  'log.issueZeekSourceIp': 'Zeek бастапқы мекенжайы жарамды IP мекенжайы емес.',
  'log.issueZeekDestinationIp': 'Zeek мақсатты мекенжайы жарамды IP мекенжайы емес.',
  'log.issueSyslogStructured': 'Syslog құрылымдалған деректері бұзылған.',
  'log.issueSyslogPriorityMalformed': 'Syslog басымдығы бұзылған.',
  'log.issueSyslogPriorityRange': 'Syslog басымдығы 0-ден 191-ге дейінгі сан болуы керек.',
  'log.issueSyslogNotRfc5424': 'Syslog жолы жарамды RFC 5424 хабарламасы емес.',
  'log.issueSyslogVersion':
    'Қолдау көрсетілмейтін syslog нұсқасы; тек RFC 5424 1-нұсқасы қолданылады.',
  'log.issueSyslogUnparsed': 'Syslog жолын талдау мүмкін болмады.',
  'log.issueSyslogTimestampMissing': 'Syslog уақыт белгісі жоқ.',
  'log.issueSyslogHostname': 'Syslog хост атауы жарамсыз.',
  'log.issueRfc3164Line':
    'RFC 3164 syslog-та жыл мен уақыт белдеуі жоқ; RFC 5424 немесе нормаланған JSON экспорттаңыз.',
};

export const LOG_DICTIONARIES: Readonly<
  Record<Locale, Readonly<Record<LogMessageKey, Message>>>
> = {
  en: logEn,
  ru: logRu,
  kk: logKk,
};

function isPluralMessage(message: Message): message is Exclude<Message, string> {
  return typeof message === 'object' && message !== null && typeof message.other === 'string';
}

const pluralCache = new Map<Locale, Intl.PluralRules>();

function pluralRules(locale: Locale): Intl.PluralRules {
  let rules = pluralCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralCache.set(locale, rules);
  }
  return rules;
}

function interpolateLog(
  template: string,
  params: MessageParams | undefined,
  locale: Locale,
): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    return typeof value === 'number' && Number.isFinite(value)
      ? formatNumber(value, locale)
      : String(value);
  });
}

function renderLogMessage(
  message: Message,
  locale: Locale,
  params: MessageParams | undefined,
): string {
  if (!isPluralMessage(message)) return interpolateLog(message, params, locale);
  const raw = params?.count;
  const count = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  if (typeof raw === 'number' || typeof raw === 'string') {
    if (Number.isFinite(count)) {
      const form = pluralRules(locale).select(count) as keyof typeof message;
      return interpolateLog(message[form] ?? message.other, params, locale);
    }
  }
  return interpolateLog(message.other, params, locale);
}

/** Translate a local Logs key with active locale -> EN -> key fallback. */
export function translateLog(
  locale: Locale,
  key: LogMessageKey,
  params?: MessageParams,
  dictionary?: Partial<Record<LogMessageKey, Message>>,
): string {
  const active = isLocale(locale) ? locale : 'en';
  const source = dictionary ?? LOG_DICTIONARIES[active];
  const own = Object.prototype.hasOwnProperty.call(source, key) ? source[key] : undefined;
  const message = own ?? logEn[key] ?? String(key);
  return renderLogMessage(message, active, params);
}

/** Typed local translator for the active locale. */
export function logT(
  key: LogMessageKey,
  params?: MessageParams,
  locale: Locale = getLocale(),
): string {
  return translateLog(locale, key, params);
}

const EVENT_TYPE_KEYS: Record<EventType, LogMessageKey> = {
  recon: 'log.type.recon',
  port_scan: 'log.type.port_scan',
  phishing: 'log.type.phishing',
  credential_attack: 'log.type.credential_attack',
  c2_beacon: 'log.type.c2_beacon',
  malware: 'log.type.malware',
  lateral_movement: 'log.type.lateral_movement',
  ddos: 'log.type.ddos',
  web_attack: 'log.type.web_attack',
  defacement: 'log.type.defacement',
  data_exfiltration: 'log.type.data_exfiltration',
  ransomware: 'log.type.ransomware',
  scada_intrusion: 'log.type.scada_intrusion',
  cctv_breach: 'log.type.cctv_breach',
  policy_violation: 'log.type.policy_violation',
  anomaly: 'log.type.anomaly',
  other: 'log.type.other',
};

/** Known allowlisted event categories are localized for display; unknown values stay raw. */
export function localizeEventType(type: string, locale: Locale = getLocale()): string {
  const key = EVENT_TYPE_KEYS[type as EventType];
  return key ? translateLog(locale, key) : type;
}

const SEVERITY_KEYS: Record<string, 'severity.critical' | 'severity.high' | 'severity.medium' | 'severity.low' | 'severity.info'> = {
  critical: 'severity.critical',
  high: 'severity.high',
  medium: 'severity.medium',
  low: 'severity.low',
  info: 'severity.info',
};

/** Known severities use shared severity labels; unknown values stay raw. */
export function localizeSeverity(severity: string, locale: Locale = getLocale()): string {
  const key = SEVERITY_KEYS[severity];
  return key ? translate(locale, key) : severity;
}

const TYPE_BASIS_KEYS: Record<string, LogMessageKey> = {
  'Contract event type · source-reported': 'log.typeBasisContract',
  'Unlisted event type — shown as Other': 'log.typeBasisUnlisted',
  'Suricata alert category · source-reported': 'log.typeBasisSuricataCategory',
  'Unlisted alert category — shown as Other': 'log.typeBasisSuricataUnlisted',
  'No alert category — shown as Other': 'log.typeBasisSuricataNone',
  'Zeek notice rule · source-reported': 'log.typeBasisZeek',
  'Unclassified Zeek notice — shown as Other': 'log.typeBasisZeekUnclassified',
  'Unclassified syslog entry — shown as Other': 'log.typeBasisSyslog',
};

export function localizeTypeBasis(raw: string, locale: Locale = getLocale()): string {
  const key = TYPE_BASIS_KEYS[raw];
  return key ? translateLog(locale, key) : raw;
}

const SEVERITY_BASIS_KEYS: Record<string, LogMessageKey> = {
  'Contract severity · source-reported': 'log.sevBasisContract',
  'Unlisted severity — shown as info': 'log.sevBasisUnlisted',
  'No usable source-reported Suricata level — shown as info': 'log.sevBasisSuricataNone',
  'Zeek notice rule · source-reported': 'log.sevBasisZeek',
  'No Zeek notice rule — shown as info': 'log.sevBasisZeekNone',
  'Syslog log level not stated — shown as info, not an attack severity':
    'log.sevBasisSyslogNone',
};

export function localizeSeverityBasis(raw: string, locale: Locale = getLocale()): string {
  const suricata = /^Suricata alert level (\d+) · source-reported(, shown as info)?$/.exec(raw);
  if (suricata) {
    return translateLog(
      locale,
      suricata[2] ? 'log.sevBasisSuricataLevelInfo' : 'log.sevBasisSuricataLevel',
      { level: suricata[1] },
    );
  }
  const syslog = /^Syslog log level ([^ ]+) · not an attack severity$/.exec(raw);
  if (syslog) {
    return translateLog(locale, 'log.sevBasisSyslogLevel', { level: syslog[1] });
  }
  const key = SEVERITY_BASIS_KEYS[raw];
  return key ? translateLog(locale, key) : raw;
}

const SKIPPED_KEYS: Record<string, LogMessageKey> = {
  'Non-alert Suricata record (flow/context ignored)': 'log.skippedSuricataNonAlert',
};

export function localizeSkippedReason(raw: string, locale: Locale = getLocale()): string {
  const key = SKIPPED_KEYS[raw];
  return key ? translateLog(locale, key) : raw;
}

const FAILURE_MESSAGE_KEYS: Record<string, LogMessageKey> = {
  'The file is empty. Nothing was imported.': 'log.failureEmpty',
  'The file does not contain a JSON array, object, or JSON lines. Nothing was imported.':
    'log.failureJsonInput',
  'The JSON array could not be parsed. Nothing was imported.': 'log.failureJsonArray',
  'The JSON object could not be parsed. Nothing was imported.': 'log.failureJsonObject',
  'The JSON array contains no records. Nothing was imported.': 'log.failureJsonEmpty',
  'The JSON document must be an object or an array of objects.': 'log.failureJsonShape',
  'The file has more than 5,000 records. Nothing was imported.': 'log.failureTooMany',
  'The file contains binary data or NUL bytes and was not imported.': 'log.failureBinaryNul',
  'The file contains binary data or control characters and was not imported.':
    'log.failureBinaryControl',
  'The file is not valid UTF-8 text and was not imported.': 'log.failureEncoding',
  'The Zeek #separator directive is not valid. Nothing was imported.': 'log.failureZeekSeparator',
  'The Zeek file changes #separator between concatenated logs. Nothing was imported.':
    'log.failureZeekSeparatorChange',
  'The Zeek #fields header contains duplicate field names. Nothing was imported.':
    'log.failureZeekFieldsDup',
  'The Zeek file changes #fields between concatenated logs. Nothing was imported.':
    'log.failureZeekFieldsChange',
  'The Zeek file changes #path between concatenated logs. Nothing was imported.':
    'log.failureZeekPathChange',
  'The Zeek file contains data before a valid #fields header. Nothing was imported.':
    'log.failureZeekDataBeforeFields',
  'Only Zeek notice.log TSV with a #fields header is supported. Nothing was imported.':
    'log.failureZeekNeedsFields',
  'Only Zeek notice.log TSV is supported; other Zeek log paths are not imported.':
    'log.failureZeekOnlyNotice',
  'Only Zeek notice.log TSV with ts and note columns is supported. Nothing was imported.':
    'log.failureZeekNeedsColumns',
  'The Zeek file contains no notice records. Nothing was imported.': 'log.failureZeekEmpty',
  'Unrecognized text format. Nothing was imported.': 'log.failureUnsupportedFormat',
  'CSV is not supported. Nothing was imported.': 'log.failureCsv',
  'The selected format is not supported. Nothing was imported.': 'log.failureSelectedFormat',
  'RFC 3164 syslog is not supported because it has no year or time zone. Nothing was imported.':
    'log.failureRfc3164',
  'The file could not be parsed. Nothing was imported.': 'log.failureParse',
};

const GUIDANCE_KEYS: Record<string, LogMessageKey> = {
  'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog.':
    'log.guidanceFormats',
  'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog. CSV is not supported.':
    'log.guidanceFormatsNoCsv',
  'Export RFC 5424 syslog (which includes a year and an explicit time zone) or use normalized JSON.':
    'log.guidanceRfc5424',
};

/** Localize fixed parser/UI failure copy; unknown future messages remain unchanged. */
export function localizeFailure(
  failure: ImportFailure,
  locale: Locale = getLocale(),
): { message: string; guidance?: string } {
  const lineTooLong = /^Line (\d+) is longer than the 16,384-character limit\. Nothing was imported\.$/.exec(
    failure.message,
  );
  let message: string;
  if (lineTooLong) {
    message = translateLog(locale, 'log.failureLineTooLong', { line: lineTooLong[1] });
  } else if (failure.code === 'oversize') {
    message = translate(locale, 'logs.fileTooLarge');
  } else if (failure.code === 'read_failed') {
    message = translate(locale, 'logs.fileReadError');
  } else {
    const key = FAILURE_MESSAGE_KEYS[failure.message];
    message = key ? translateLog(locale, key) : failure.message;
  }
  if (!failure.guidance) return { message };
  const guidanceKey = GUIDANCE_KEYS[failure.guidance];
  return {
    message,
    guidance: guidanceKey ? translateLog(locale, guidanceKey) : failure.guidance,
  };
}

const ISSUE_KEYS: Record<string, LogMessageKey> = {
  'Timestamp is missing or not text.': 'log.issueTimestampMissingOrText',
  'Timestamp is missing.': 'log.issueTimestampMissing',
  'Timestamp must include a time zone.': 'log.issueTimestampZone',
  'Timestamp is not a valid ISO-8601 date and time.': 'log.issueTimestampInvalid',
  'Timestamp date components are out of range.': 'log.issueTimestampDateRange',
  'Timestamp time components are out of range.': 'log.issueTimestampTimeRange',
  'Timestamp time zone offset is out of range.': 'log.issueTimestampOffsetRange',
  'Timestamp is out of range.': 'log.issueTimestampRange',
  'Zeek timestamp is missing.': 'log.issueZeekTimestampMissing',
  'Zeek timestamp is not a valid epoch time.': 'log.issueZeekTimestampInvalid',
  'Zeek timestamp is out of range.': 'log.issueZeekTimestampRange',
  'Event type must be text.': 'log.issueEventTypeText',
  'Severity must be text.': 'log.issueSeverityText',
  'Record is too deeply nested to compare.': 'log.issueTooDeep',
  'Source endpoint is missing or not an object.': 'log.issueSourceEndpoint',
  'Destination endpoint is missing or not an object.': 'log.issueDestinationEndpoint',
  'Source IP is not a valid IP address.': 'log.issueSourceIp',
  'Destination IP is not a valid IP address.': 'log.issueDestinationIp',
  'Source host is not a valid host name.': 'log.issueSourceHost',
  'Destination host is not a valid host name.': 'log.issueDestinationHost',
  'Asset reference must be text or null.': 'log.issueAssetRef',
  'Suricata record is missing event_type.': 'log.issueSuricataEventType',
  'Suricata alert object is missing.': 'log.issueSuricataAlert',
  'Suricata source IP is not a valid IP address.': 'log.issueSuricataSourceIp',
  'Suricata destination IP is not a valid IP address.': 'log.issueSuricataDestinationIp',
  'Record is not a JSON object.': 'log.issueNotJsonObject',
  'Line is not a JSON object.': 'log.issueLineNotJsonObject',
  'Malformed JSON line.': 'log.issueMalformedJsonLine',
  'Zeek row does not match the #fields column count.': 'log.issueZeekColumns',
  'Zeek source address is not a valid IP address.': 'log.issueZeekSourceIp',
  'Zeek destination address is not a valid IP address.': 'log.issueZeekDestinationIp',
  'Syslog structured data is malformed.': 'log.issueSyslogStructured',
  'Syslog priority is malformed.': 'log.issueSyslogPriorityMalformed',
  'Syslog priority must be a number from 0 to 191.': 'log.issueSyslogPriorityRange',
  'Syslog line is not a valid RFC 5424 message.': 'log.issueSyslogNotRfc5424',
  'Unsupported syslog version; only RFC 5424 version 1 is supported.':
    'log.issueSyslogVersion',
  'Syslog line could not be parsed.': 'log.issueSyslogUnparsed',
  'Syslog timestamp is missing.': 'log.issueSyslogTimestampMissing',
  'Syslog hostname is not valid.': 'log.issueSyslogHostname',
  'RFC 3164 syslog has no year or time zone; export RFC 5424 or normalized JSON.':
    'log.issueRfc3164Line',
};

export function localizeIssueMessage(raw: string, locale: Locale = getLocale()): string {
  const key = ISSUE_KEYS[raw];
  return key ? translateLog(locale, key) : raw;
}
