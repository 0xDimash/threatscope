/** Text the scripts write: names on the buildings, the layers of the log line, buttons and results. */
import { assetName } from '../data';

interface Ui {
  names: Record<string, string>;
  play: string;
  pause: string;
  seconds(n: number): string;
  picked(name: string, hits: number, first: string): string;
  /** Shown instead of the controls when the browser cannot draw the city. */
  pictures: string;
  facts: Array<[string, string]>;
  risk: [string, string, string];
}

const en: Ui = {
  names: {},
  play: 'Play the story',
  pause: 'Pause',
  seconds: (n) => `${n} ${n === 1 ? 'second' : 'seconds'}`,
  picked: (name, hits, first) => (hits ? `${name} is hit ${hits === 1 ? 'once' : `${hits} times`}, first at ${first}.` : `${name} is never hit.`),
  pictures: 'This browser cannot draw the 3D city, so you are seeing still pictures of it. Where WebGL works, you can turn the city and move to any second.',
  facts: [['What', 'Password attack'], ['How serious', 'High'], ['Where', 'Egov Portal']],
  risk: ['risk points of 100', '10 for the attack', 'x 1.3 for an important device'],
};

const ru: Ui = {
  names: {
    'asset-city-perimeter-fw': 'Межсетевой экран города',
    'asset-egov-gateway': 'Шлюз eGov',
    'asset-egov-portal': 'Портал eGov',
    'asset-akimat-portal': 'Портал акимата',
    'asset-112-emergency': 'Служба 112',
    'asset-open-data-portal': 'Портал открытых данных',
    'asset-municipal-dc': 'Городской дата-центр',
    'asset-citizen-registry-db': 'База данных жителей',
    'asset-utility-payment-gw': 'Шлюз оплаты услуг',
    'asset-water-scada': 'Водоснабжение (SCADA)',
    'asset-power-grid-scada': 'Электросеть (SCADA)',
    'asset-traffic-control': 'Управление движением',
    'asset-cctv-network': 'Сеть видеонаблюдения',
    'asset-transit-onay': 'Транспорт (ONAY)',
    'asset-city-health-net': 'Сеть здравоохранения',
  },
  play: 'Запустить историю',
  pause: 'Пауза',
  seconds: (n) => `${n} с`,
  picked: (name, hits, first) => (hits ? `${name}. Атак: ${hits}, первая в ${first}.` : `${name}. Атак не было.`),
  pictures: 'Этот браузер не может нарисовать 3D-город, поэтому вы видите его снимки. Там, где работает WebGL, город можно повернуть и перейти к любой секунде.',
  facts: [['Что', 'Подбор пароля'], ['Опасность', 'Высокая'], ['Где', 'Портал eGov']],
  risk: ['баллов риска из 100', '10 за саму атаку', 'x 1,3 за важное устройство'],
};

const kk: Ui = {
  names: {
    'asset-city-perimeter-fw': 'Қаланың желіаралық экраны',
    'asset-egov-gateway': 'eGov шлюзі',
    'asset-egov-portal': 'eGov порталы',
    'asset-akimat-portal': 'Әкімдік порталы',
    'asset-112-emergency': '112 қызметі',
    'asset-open-data-portal': 'Ашық деректер порталы',
    'asset-municipal-dc': 'Қалалық дата-орталық',
    'asset-citizen-registry-db': 'Тұрғындар дерекқоры',
    'asset-utility-payment-gw': 'Коммуналдық төлем шлюзі',
    'asset-water-scada': 'Сумен жабдықтау (SCADA)',
    'asset-power-grid-scada': 'Электр желісі (SCADA)',
    'asset-traffic-control': 'Жол қозғалысын басқару',
    'asset-cctv-network': 'Бейнебақылау желісі',
    'asset-transit-onay': 'Көлік (ONAY)',
    'asset-city-health-net': 'Денсаулық сақтау желісі',
  },
  play: 'Оқиғаны көрсету',
  pause: 'Кідірту',
  seconds: (n) => `${n} секунд`,
  picked: (name, hits, first) => (hits ? `${name}. Шабуыл саны: ${hits}, алғашқысы: ${first}.` : `${name}. Шабуыл болған жоқ.`),
  pictures: 'Бұл браузер 3D қаланы сала алмайды, сондықтан сіз оның суреттерін көріп тұрсыз. WebGL жұмыс істейтін жерде қаланы бұрып, кез келген секундқа өтуге болады.',
  facts: [['Не болды', 'Құпиясөзді іріктеу'], ['Қауіптілігі', 'Жоғары'], ['Қайда', 'eGov порталы']],
  risk: ['тәуекел балы, 100-ден', 'шабуыл үшін 10', 'маңызды құрылғы үшін x 1,3'],
};

export const UI = { en, ru, kk };
export type Lang = keyof typeof UI;
export const lang: Lang = ((l) => (l in UI ? l : 'en') as Lang)(globalThis.document?.documentElement.lang ?? 'en');
export const ui = UI[lang];
/** Inter has the Russian and Kazakh letters that Archivo lacks. */
export const FACE = lang === 'en' ? 'Archivo' : 'Inter';
export const buildingName = (id: string): string => ui.names[id] ?? assetName(id);
