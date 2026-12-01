// Узлы машины: ключевые слова для автосортировки записей, детали и линейные схемы.
// Схемы нарисованы вручную в техническом стиле (viewBox 0 0 420 240).

export const NODES = [
  {
    id: 'engine', name: 'Двигатель', short: 'M111 · 1.8', color: '#e0a458',
    kw: ['масл', 'помп', 'термостат', 'антифриз', 'ремен', 'ремн', 'ролик', 'фильтр', 'свеч', 'бронепров', 'дроссел', 'сальник', 'грм', 'двигат', 'мотор', 'форсун', 'радиатор'],
    parts: [
      { id: 'oil', name: 'Масло', kw: ['масл'], at: [210, 196] },
      { id: 'filters', name: 'Фильтры', kw: ['фильтр'], at: [316, 156] },
      { id: 'cool', name: 'Охлаждение: помпа, термостат, антифриз', kw: ['помп', 'термостат', 'антифриз', 'радиатор'], at: [82, 84] },
      { id: 'belt', name: 'Ремни и ролики', kw: ['ремен', 'ремн', 'ролик', 'натяж'], at: [46, 118] },
      { id: 'ign', name: 'Свечи и провода', kw: ['свеч', 'бронепров'], at: [196, 34] },
      { id: 'fuel', name: 'Дроссель и топливо', kw: ['дроссел', 'топлив', 'форсун'], at: [340, 70] },
      { id: 'seal', name: 'Сальники', kw: ['сальник'], at: [292, 112] },
    ],
    drawing: `
      <rect x="120" y="92" width="170" height="88" rx="6"/>
      <rect x="126" y="56" width="158" height="36" rx="4"/>
      <path d="M140 56v-14M180 56v-14M220 56v-14M260 56v-14"/>
      <circle cx="140" cy="38" r="4"/><circle cx="180" cy="38" r="4"/><circle cx="220" cy="38" r="4"/><circle cx="260" cy="38" r="4"/>
      <path d="M130 180l10 24h130l10-24"/>
      <circle cx="82" cy="152" r="26"/><circle cx="82" cy="152" r="6"/>
      <circle cx="82" cy="84" r="16"/><circle cx="46" cy="118" r="11"/>
      <path d="M58 160 Q34 140 36 118 Q40 92 66 80 Q82 64 98 82 L106 150"/>
      <rect x="8" y="40" width="12" height="150" rx="2"/>
      <path d="M14 40v150M8 70h12M8 100h12M8 130h12M8 160h12" class="thin"/>
      <rect x="304" y="140" width="24" height="36" rx="7"/>
      <path d="M284 72h40"/><circle cx="340" cy="70" r="15"/><path d="M355 70h50"/>
      <path d="M150 120h110M150 140h110" class="thin"/>`,
    focus: [0.7, 0.72, 0.1], zoom: 0.6, xray: 'full',
  },
  {
    id: 'gearbox', name: 'КПП и трансмиссия', short: 'МКПП · сцепление · мост', color: '#9d8df1',
    kw: ['мкпп', 'кпп', 'короб', 'сцеплен', 'маховик', 'редуктор', 'муфт', 'кардан', 'полуос'],
    parts: [
      { id: 'clutch', name: 'Сцепление и маховик', kw: ['сцеплен', 'маховик'], at: [96, 120] },
      { id: 'box', name: 'Коробка: масло, сальники', kw: ['мкпп', 'кпп', 'короб'], at: [182, 120] },
      { id: 'coupling', name: 'Эластичная муфта', kw: ['муфт'], at: [250, 120] },
      { id: 'diff', name: 'Задний редуктор', kw: ['редуктор'], at: [382, 120] },
    ],
    drawing: `
      <rect x="8" y="78" width="56" height="84" rx="4" class="thin"/>
      <path d="M70 66 L132 84 V156 L70 174 Z"/>
      <circle cx="96" cy="120" r="34"/><circle cx="96" cy="120" r="12"/>
      <rect x="132" y="94" width="100" height="52" rx="6"/>
      <path d="M150 94v52M170 94v52M190 94v52M210 94v52" class="thin"/>
      <path d="M232 112h12M232 128h12"/>
      <ellipse cx="250" cy="120" rx="7" ry="20"/>
      <path d="M257 115h100M257 125h100"/>
      <circle cx="382" cy="120" r="26"/><circle cx="382" cy="120" r="9"/>
      <path d="M382 94V20M382 146v74M372 20h20M372 220h20"/>`,
    focus: [1.9, 0.4, 0], zoom: 0.72, xray: 'full', az: -1.15,
  },
  {
    id: 'chassis', name: 'Ходовая и рулевое', short: 'подвеска · шины · рулевое', color: '#5fb3a1',
    kw: ['стойк', 'стоек', 'шаров', 'рычаг', 'сайлент', 'тяг', 'маятник', 'развал', 'схожд', 'пружин', 'ходов', 'рулев', 'амортиз', 'стабилиз', 'шин', 'резин', 'покрыш', 'колес', 'колёс', 'лодоч', 'балк', 'ступиц', 'подшипник ступ'],
    parts: [
      { id: 'struts', name: 'Стойки и амортизаторы', kw: ['стойк', 'стоек', 'амортиз', 'стабилиз'], at: [66, 40] },
      { id: 'ball', name: 'Шаровые опоры', kw: ['шаров'], at: [96, 62] },
      { id: 'arms', name: 'Рычаги и сайлент-блоки', kw: ['рычаг', 'сайлент', 'лодоч', 'балк', 'ходовк'], at: [330, 72] },
      { id: 'steer', name: 'Рулевое: трапеция, маятник, тяги', kw: ['рулев', 'маятник', 'тяг', 'демпфер руля'], at: [128, 120] },
      { id: 'springs', name: 'Пружины', kw: ['пружин'], at: [345, 196] },
      { id: 'align', name: 'Развал-схождение', kw: ['развал', 'схожд'], at: [210, 120] },
      { id: 'tires', name: 'Шины', kw: ['шин', 'резин', 'покрыш', 'колес', 'колёс'], at: [66, 210] },
    ],
    drawing: `
      <rect x="40" y="20" width="52" height="26" rx="5"/><rect x="40" y="194" width="52" height="26" rx="5"/>
      <rect x="318" y="20" width="52" height="26" rx="5"/><rect x="318" y="194" width="52" height="26" rx="5"/>
      <path d="M66 46v148" class="thin"/>
      <path d="M66 54 L112 84 L74 96 Z"/><path d="M66 186 L112 156 L74 144 Z"/>
      <circle cx="66" cy="40" r="8"/><circle cx="66" cy="200" r="8"/>
      <rect x="116" y="96" width="24" height="20" rx="3"/>
      <path d="M128 116 L128 148 M80 60 L128 106 M80 180 L128 148"/>
      <circle cx="128" cy="148" r="5"/>
      <path d="M140 120 H300" class="dash"/>
      <circle cx="345" cy="120" r="15"/><path d="M345 46v59M345 135v59"/>
      <path d="M345 60 L300 76 L345 90 M345 180 L300 164 L345 150"/>
      <path d="M330 186 l8 -6 l8 6 l8 -6 l8 6" class="thin"/>`,
    focus: [0.85, 0.35, 0.75], zoom: 0.58, xray: 'full',
  },
  {
    id: 'brakes', name: 'Тормоза', short: 'колодки · диски', color: '#e06c5a',
    kw: ['колод', 'тормоз', 'суппорт', 'тормозн'],
    parts: [
      { id: 'pads', name: 'Колодки', kw: ['колод'], at: [232, 82] },
      { id: 'discs', name: 'Диски', kw: ['диск'], at: [150, 54] },
      { id: 'calipers', name: 'Суппорты', kw: ['суппорт'], at: [246, 128] },
      { id: 'fluid', name: 'Тормозная жидкость', kw: ['жидкост'], at: [348, 64] },
    ],
    drawing: `
      <circle cx="150" cy="120" r="80"/><circle cx="150" cy="120" r="66" class="thin"/>
      <circle cx="150" cy="120" r="30"/><circle cx="150" cy="120" r="10"/>
      <circle cx="150" cy="98" r="4"/><circle cx="171" cy="113" r="4"/><circle cx="163" cy="138" r="4"/><circle cx="137" cy="138" r="4"/><circle cx="129" cy="113" r="4"/>
      <path d="M206 58 Q246 90 246 120 Q246 150 206 182 L192 168 Q228 140 228 120 Q228 100 192 72 Z"/>
      <path d="M214 76 Q236 98 236 120" class="thin"/>
      <rect x="330" y="46" width="36" height="44" rx="5"/><path d="M330 60h36" class="thin"/>
      <path d="M348 90 V200 H250" class="dash"/>`,
    focus: [0.85, 0.31, 0.72], zoom: 0.48, xray: 'full',
  },
  {
    id: 'exhaust', name: 'Выхлоп', short: 'катализатор · глушитель', color: '#a7adb6',
    kw: ['катализ', 'пламегас', 'глушит', 'выхлоп', 'гофр', 'резонатор'],
    parts: [
      { id: 'cat', name: 'Катализатор', kw: ['катализ'], at: [140, 120] },
      { id: 'flame', name: 'Пламегаситель', kw: ['пламегас', 'резонатор'], at: [238, 120] },
      { id: 'muffler', name: 'Глушитель', kw: ['глушит'], at: [344, 120] },
    ],
    drawing: `
      <path d="M20 70 Q60 70 70 110 M20 90 Q55 90 70 112 M20 150 Q60 150 70 128 M20 170 Q60 170 70 130"/>
      <path d="M70 115h40M70 125h40"/>
      <rect x="110" y="98" width="60" height="44" rx="18"/>
      <path d="M170 115h40M170 125h40"/>
      <rect x="210" y="104" width="56" height="32" rx="10"/>
      <path d="M266 115h34M266 125h34"/>
      <rect x="300" y="88" width="88" height="64" rx="16"/>
      <path d="M388 112h24M388 128h24" />
      <path d="M316 104h56M316 136h56" class="thin"/>`,
    focus: [3.4, 0.25, 0.35], zoom: 0.7, xray: 'full', az: 0.95,
  },
  {
    id: 'body', name: 'Кузов', short: 'панели · бампера · ржавчина', color: '#6fa3e0',
    kw: ['капот', 'бампер', 'костоправ', 'рыжик', 'крыл', 'морд', 'кузов', 'покрас', 'свар', 'реснич', 'порог', 'двер', 'багажник', 'зеркал'],
    parts: [
      { id: 'front', name: 'Перед: капот, бампер, морда', kw: ['капот', 'бампер', 'морд', 'реснич'], at: [80, 120] },
      { id: 'work', name: 'Кузовной ремонт и покраска', kw: ['костоправ', 'рыжик', 'кузов', 'свар', 'покрас', 'порог'], at: [230, 50] },
    ],
    drawing: `
      <path d="M44 70 Q44 40 74 40 H350 Q384 40 384 70 V170 Q384 200 350 200 H74 Q44 200 44 170 Z"/>
      <path d="M34 66 V174" />
      <path d="M150 44 V196M268 44 V196" class="thin"/>
      <path d="M150 52 Q176 120 150 188" />
      <path d="M150 52 H306 Q322 120 306 188 H150" class="thin"/>
      <path d="M306 52 Q322 120 306 188"/>
      <path d="M394 66 V174"/>
      <path d="M60 60 L140 54 M60 180 L140 186" class="thin"/>`,
    focus: [2.25, 0.75, 0.2], zoom: 0.92, xray: 'none',
  },
  {
    id: 'interior', name: 'Салон', short: 'печка · сиденья · мультимедиа', color: '#d48fb8',
    kw: ['печк', 'чехл', 'чехол', 'накид', 'органайзер', 'магнитол', 'салон', 'сиден', 'кондиц', 'панел'],
    parts: [
      { id: 'heater', name: 'Печка и радиатор печки', kw: ['печк'], at: [110, 70] },
      { id: 'trim', name: 'Чехлы и аксессуары', kw: ['чехл', 'чехол', 'накид', 'органайзер'], at: [214, 76] },
      { id: 'audio', name: 'Магнитола', kw: ['магнитол'], at: [118, 132] },
    ],
    drawing: `
      <path d="M90 30 Q74 120 90 210" />
      <path d="M90 30 H130 Q140 120 130 210 H90"/>
      <circle cx="116" cy="70" r="16" class="thin"/>
      <rect x="108" y="112" width="20" height="40" rx="3"/>
      <rect x="176" y="40" width="70" height="60" rx="12"/><rect x="176" y="140" width="70" height="60" rx="12"/>
      <rect x="246" y="46" width="16" height="48" rx="6"/><rect x="246" y="146" width="16" height="48" rx="6"/>
      <rect x="296" y="36" width="70" height="168" rx="14"/>
      <path d="M296 120h70" class="thin"/>`,
    focus: [2.6, 1.0, 0], zoom: 0.68, xray: 'glass',
  },
  {
    id: 'electric', name: 'Электрика и свет', short: 'АКБ · свет · проводка', color: '#e8d35a',
    kw: ['аккумулятор', 'акб', 'ламп', 'фар', 'поворотник', 'подномерник', 'генератор', 'стартер', 'проводк', 'коса', 'косы', 'фишк', 'фишек', 'регистратор', 'камер', 'диагност', 'предохран'],
    parts: [
      { id: 'battery', name: 'Аккумулятор', kw: ['аккумулятор', 'акб'], at: [120, 60] },
      { id: 'alt', name: 'Генератор и стартер', kw: ['генератор', 'стартер'], at: [120, 168] },
      { id: 'lights', name: 'Фары, фонари, лампы', kw: ['ламп', 'фар', 'поворотник', 'подномерник'], at: [40, 76] },
      { id: 'wiring', name: 'Проводка и разъёмы', kw: ['проводк', 'коса', 'косы', 'фишк', 'фишек'], at: [230, 120] },
      { id: 'gadgets', name: 'Регистратор и камера', kw: ['регистратор', 'камер'], at: [380, 120] },
      { id: 'diag', name: 'Диагностика', kw: ['диагност'], at: [176, 120] },
    ],
    drawing: `
      <path d="M44 70 Q44 40 74 40 H350 Q384 40 384 70 V170 Q384 200 350 200 H74 Q44 200 44 170 Z" class="thin"/>
      <rect x="34" y="60" width="16" height="34" rx="3"/><rect x="34" y="146" width="16" height="34" rx="3"/>
      <rect x="378" y="62" width="14" height="30" rx="3"/><rect x="378" y="148" width="14" height="30" rx="3"/>
      <rect x="100" y="46" width="40" height="28" rx="3"/><path d="M108 46v-6M132 46v-6"/>
      <circle cx="120" cy="168" r="14"/><path d="M114 168h12M120 162v12" class="thin"/>
      <path d="M140 60 Q190 64 196 120 Q200 176 134 168 M196 120 H370 M50 77 Q90 80 100 62 M50 163 Q100 160 106 168" class="dash"/>
      <rect x="166" y="110" width="20" height="20" rx="3"/>`,
    focus: [0.35, 0.65, 0.3], zoom: 0.6, xray: 'full',
  },
  {
    id: 'other', name: 'Прочее', short: 'ДТП · разное', color: '#8b9097',
    kw: ['дтп', 'чужой', 'чужая', 'штраф', 'страховк', 'мойк'],
    parts: [], drawing: '', focus: [2.25, 0.6, 0], zoom: 1, xray: 'none',
  },
];

export const NODE_BY_ID = Object.fromEntries(NODES.map(n => [n.id, n]));

// Порядок проверки важен: «масло КПП» должно попасть в КПП раньше, чем в двигатель.
const ORDER = ['other', 'interior', 'gearbox', 'brakes', 'exhaust', 'body', 'electric', 'chassis', 'engine'];

export function classify(item, override) {
  const o = String(override || '').trim().toLowerCase();
  if (o) {
    const hit = NODES.find(n => n.name.toLowerCase().startsWith(o) || o.startsWith(n.name.toLowerCase().slice(0, 4)));
    if (hit) return hit.id;
  }
  const t = String(item).toLowerCase();
  for (const id of ORDER) if (NODE_BY_ID[id].kw.some(k => t.includes(k))) return id;
  return 'other';
}

export const partMatches = (part, rec) => part.kw.some(k => rec.item.toLowerCase().includes(k));
