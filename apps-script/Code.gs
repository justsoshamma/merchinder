/**
 * Мерчиндер – посредник между приложением, Google Диском и Claude API.
 * Работает под аккаунтом Даши. Данные: папка «Мерчиндер – банк идей» на Диске.
 * Настройки скрипта (Project Settings → Script Properties):
 *   ANTHROPIC_API_KEY – ключ Claude API (вставляет Даша);
 *   ACCESS_CODE – код входа в приложение (создается функцией setup).
 */

var MODEL_CARD = 'claude-sonnet-5-5';
var MODEL_MATCH = 'claude-opus-5-5';
// Цены, долларов за миллион токенов (platform.claude.com/docs/en/about-claude/pricing, 4 декабря 2026)
var PRICES = {'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20]};

var FIELDS = [
  ['id', 'id'], ['created', 'Создано'], ['status', 'Статус'], ['kind', 'Вид'], ['title', 'Название'],
  ['what', 'Что это'], ['comment', 'Комментарий Даши'], ['comment_raw', 'Комментарий как надиктован'],
  ['look', 'На что смотреть'], ['apply', 'Как можно применить'], ['tasks', 'Задачи'], ['audience', 'Для кого'],
  ['where', 'Где пользуются'], ['senses', 'Ощущения'], ['effect', 'Эффект'], ['priemy', 'Приемы'],
  ['new_priemy', 'Новые приемы'], ['mechanics', 'Механика'], ['lifetime', 'Срок жизни'], ['materials', 'Материалы'],
  ['feasibility', 'Реализуемость'], ['links', 'Связи'], ['url', 'Ссылка'], ['source_note', 'Источник'],
  ['photos', 'Фото'], ['archived', 'В архиве']
];
var EDITABLE = ['kind','title','what','comment','look','apply','tasks','audience','where','senses','effect','priemy','new_priemy','mechanics','lifetime','materials','feasibility','links','url','source_note'];
var BRAND_FIELDS = [
  ['id', 'id'], ['created', 'Создано'], ['name', 'Название'], ['category', 'Категория'], ['city', 'Город'],
  ['what', 'Что делают'], ['site', 'Сайт'], ['socials', 'Соцсети'], ['contact', 'Контакт'],
  ['status', 'Статус для бюро'], ['cards', 'Карточки'], ['source', 'Источник'], ['notes', 'Заметки']
];
var BRAND_CATEGORIES = ['Одежда', 'Обувь', 'Сумки', 'Аксессуары', 'Украшения', 'Керамика', 'Для дома', 'Детское', 'Уходы', 'Художники', 'Фотографы'];
var BRAND_STATUSES = ['не писали', 'написали', 'ответили', 'работали вместе', 'не подходит'];
var KINDS = ['предмет', 'прием', 'механика', 'материал', 'кейс', 'мысль Даши'];

var SHEETS = {
  cards: ['Карточки', FIELDS.map(function (f) { return f[1]; })],
  thumbs: ['Миниатюры', ['id', 'Миниатюра']],
  priemy: ['Словарь приемов', ['Прием', 'Что это значит', 'Почему работает', 'Как применить', 'Откуда']],
  rules: ['Правила', ['id', 'Дата', 'Тип', 'Текст', 'Откуда', 'Активно']],
  comments: ['Комментарии', ['Дата', 'Карточка', 'Поле', 'Комментарий', 'Что изменено', 'Вывод', 'Ответ Claude']],
  spend: ['Расход', ['Дата', 'Действие', 'Модель', 'Токены на вход', 'Токены на выход', 'Стоимость, $']],
  brands: ['Бренды', BRAND_FIELDS.map(function (f) { return f[1]; })]
};

var PRIEMY_START = [
 {
  "name": "Эксклюзивность",
  "what": "Мерч, который можно купить только здесь и сейчас. Привязка к месту, событию, времени.",
  "why": "Создает ощущение ценности и срочности. «Не купишь сейчас – не купишь никогда» – мощный триггер. Плюс такой мерч становится настоящим артефактом, доказательством, что ты был в конкретном месте.",
  "how": "Лимитированные серии под события. Мерч, который продается только в конкретной локации. Сезонные коллекции. Коллабы с ограниченным тиражом."
 },
 {
  "name": "Мерч как часть опыта",
  "what": "Сувенир становится не просто финальной точкой визита, а его продолжением. Он связан с тем, что человек пережил, и помогает сохранить эти впечатления.",
  "why": "Мы покупаем не вещи, а воспоминания. Мерч, который встроен в опыт, воспринимается не как «еще одна покупка», а как естественное завершение истории. И потом каждый раз попадаясь на глаза, напоминает о ней.",
  "how": "Персонализация на месте (например, как в TeamLab, где твой же рисунок наносят на шопер). Мерч, который дает право на что-то при следующем визите. Сувениры, понятные только тем, кто был в каком-то месте или участвовал в конкретном событии."
 },
 {
  "name": "Озорство",
  "what": "Когда мерч вызывает улыбку, удивление или желание показать друзьям. Не серьезный, не пафосный, а с чувством юмора и легкостью.",
  "why": "Люди делятся тем, что их удивило. Озорной мерч становится conversation starter, его фотографируют и постят. И он показывает, что за брендом стоят живые люди с чувством юмора.",
  "how": "Неожиданные сочетания (смотри пример выставки TRIO – резинки для денег как музейный сувенир). Игра с формой. Отсылки к мемам и поп-культуре. Скрытые пасхалки."
 },
 {
  "name": "Крафтовость и ручной труд",
  "what": "Мерч, в котором видна рука мастера. Ремесленные техники, ручная работа, уникальность каждого экземпляра.",
  "why": "В мире массового производства ручная работа – это роскошь. Она создает эмоциональную связь: кто-то потратил время и вложил душу именно в эту вещь. Плюс каждый экземпляр немного отличается, а это значит, что твой сувенир один такой, он уникален.",
  "how": "Коллаборации с локальными мастерами. Видимые следы ручной работы (не прятать, а подчеркивать). Мастерские при магазинах. Подписи авторов на изделиях."
 },
 {
  "name": "Маскоты со смыслом",
  "what": "Милые пресонажи, которые несут идею бренда или места. За ними стоит история и их уникальный характер.",
  "why": "Маскот – это лицо, с которым можно выстроить отношения. Люди привязываются к персонажам, а не к логотипам. И через маскота можно рассказать то, что сложно объяснить словами.",
  "how": "Продумать характер и историю персонажа. Использовать его последовательно. Давать маскоту «жизнь» – ситуации, биографию, способы взаимодействия с миром. Не бояться делать его немного странным."
 },
 {
  "name": "Локальный контекст",
  "what": "Мерч, который имеет смысл именно здесь. Отражает специфику места, его историю, культуру, может быть даже погоду.",
  "why": "Это антипод глобализированного «одинакового везде». Локальный мерч показывает: мы понимаем, где находимся, и уважаем это место.",
  "how": "Использовать местные материалы и техники. Отсылки к локальной истории и культуре. Мерч, понятный только местным (например, мемы, крылатые фразы, местные яркие персонажи). Коллабы с местными производителями и художниками."
 },
 {
  "name": "Апсайкл и ресайкл",
  "what": "Мерч из переработанных или переиспользованных материалов. Вторая жизнь для вещей.",
  "why": "Экологичность – важный тренд, но дело не только в ней. Апсайкл-мерч несет историю: это было чем-то другим, а стало вот этим. Каждая вещь уникальна. И это честный разговор о ресурсах.",
  "how": "Партнерства с апсайкл-брендами. Использование отходов собственного производства. Прозрачность – рассказывать, из чего сделано. Не прятать следы «прошлой жизни» материала."
 },
 {
  "name": "Адаптация к образу жизни / UX",
  "what": "Мерч, который решает реальную проблему или вписывается в повседневные привычки аудитории.",
  "why": "Полезную вещь будут использовать, а не засунут в ящик. Она будет на виду, будет напоминать о бренде. И покажет, что бренд понимает свою аудиторию и знает, как она живет.",
  "how": "Исследовать реальные привычки и боли аудитории. Думать про сценарии использования. Адаптировать форм-фактор под образ жизни (например, как сделала траспортная компания с галстуком, где есть карман для транспортной карты)."
 },
 {
  "name": "Персонализация и human touch",
  "what": "Мерч, в котором есть след конкретного человека. Либо того, кто создал, либо того, кто получил.",
  "why": "Мы ценим то, что сделано «для меня» или «моими руками». Персонализация превращает массовый продукт в личную вещь. А подписи авторов создают связь между создателем и владельцем.",
  "how": "Кастомизация на месте (вышивка, гравировка, выбор элементов). Возможность собрать свою комбинацию. Бирки с подписями тех, кто делал. Привязка к личным датам."
 },
 {
  "name": "Упаковка как продукт",
  "what": "Упаковка может быть не просто оберткой, а иметь самостоятельную ценность. Ее не можно сделать такой, что не захочется выбрасывать.",
  "why": "Хорошая упаковка – это и первое впечатление, и часть опыта. Если она продумана, человек чувствует заботу. А если ее можно переиспользовать, то это двойная польза и дополнительное время контакта с брендом.",
  "how": "Думать, что будет с упаковкой после. Делать ее функциональной (например, коробка → шкатулка). Вкладывать смысл. Давать инструкции по переиспользованию."
 },
 {
  "name": "Форма как сообщение / изящный продуктовый дизайн",
  "what": "Сама форма продукта способна передать идею.",
  "why": "Это элегантно. Вместо того чтобы объяснять, ты показываешь. Такой дизайн запоминается, потому что в нем есть «аха-момент», когда получатель без объяснений понимает задумку.",
  "how": "Идти от смысла к форме, а не наоборот. Искать метафоры, которые можно воплотить физически. Играть с ожиданиями. Использовать отсутствие как прием."
 },
 {
  "name": "Мерч есть у всех",
  "what": "В Японии мерч делают все – от огромных корпораций до крошечных рамен-баров. Это часть культуры.",
  "why": "Мерч – это способ сказать «мы гордимся тем, что делаем». Даже маленький бизнес может иметь свою вещь, которую люди унесут с собой. Это точка контакта, которая живет дольше визита.",
  "how": "Не думать, что мерч – это только для больших. Начать с малого: наклейки, открытки, что-то простое. Главное, чтобы это было «про вас» и сделано с любовью."
 },
 {
  "name": "Многофункциональность",
  "what": "Одна вещь решает несколько задач или может использоваться по-разному. Не «нож швейцарский армейский» с десятью лезвиями, а элегантное совмещение функций.",
  "why": "Экономит место, деньги и ментальную энергию. Вместо трех вещей – одна, которая справляется со всем. Плюс есть момент удивления: «О, а она еще и так может!» Японцы в этом мастера – фуросики как идеальный пример: и упаковка, и сумка, и скатерть, и картина на стену.",
  "how": "Думать не «что это», а «как это можно использовать». Совмещать функции, которые нужны в одном контексте (например, косметичка-трансформер для путешествий). Добавлять неочевидные сценарии использования. Показывать все варианты, ведь иногда люди просто не догадываются, как одна вещь может использоваться по-разному."
 },
 {
  "name": "Социальная миссия",
  "what": "Мерч, который поддерживает уязвимые группы, социальные проекты или локальные сообщества. Не просто «мы за все хорошее», а конкретная помощь конкретным людям.",
  "why": "Покупка превращается в осмысленное действие. Человек не просто тратит деньги – он участвует в чем-то большем. Это создает эмоциональную связь и чувство причастности. Плюс история «кто это сделал» добавляет ценности самой вещи.",
  "how": "Партнерства с социальными предприятиями и фондами. Работа с мастерскими, где трудятся люди с инвалидностью. Рассказывать, куда идут деньги и кто стоит за продуктом. Не использовать как маркетинговый ход, только если это правда часть ДНК."
 },
 {
  "name": "Ностальгия как инструмент",
  "what": "Обращение к знакомым форматам, технологиям или образам из прошлого. Переосмысление того, что когда-то любили, на современный лад.",
  "why": "Ностальгия – это мощная эмоция. Она возвращает в беззаботное время, вызывает теплые чувства и ощущение «я помню это!». Для каждого поколения будут свои образы и предметы, но правильно сделанный ностальгический мерч точно будет работать как машина времени и создавать прочную эмоциональную связь.",
  "how": "Вспомнить, что было популярно 20-30 лет назад и переосмыслить. Использовать «устаревшие» технологии неожиданным образом. Играть с форматами из детства аудитории. Не копировать буквально, а добавлять современный твист."
 },
 {
  "name": "Коллекционность",
  "what": "Создание серий, которые хочется собирать. Механика, при которой одна покупка – это начало, а не конец.",
  "why": "Коллекционирование – это базовый человеческий инстинкт. Незавершенная серия «свербит», хочется дособрать. Это создает повод для повторных визитов и покупок. Плюс коллекционеры всегда самые лояльные и громкие фанаты, они сами продвигают бренд.",
  "how": "365 вариантов (как блески – на каждый день года). Гачча-механика (не знаешь, что выпадет). Сезонные лимитки. Серии персонажей или дизайнов. Разные версии одного продукта (цвета, размеры, коллабы). Важно показывать и рассказывать, что серия вообще существует, чтобы человек знал, что ему есть что собирать."
 }
];
var RULES_START = [
 {
  "type": "Правила разбора",
  "text": "Факты – из чего сделано, как устроено, размер, где продается, кто сделал – брать только из фото, ссылки или комментария Даши. Не додумывать. Пример ошибки: у резинок TRIO Claude написал, что картина нигде не напечатана, а она напечатана на подложке."
 },
 {
  "type": "Правила разбора",
  "text": "Догадки – для каких задач подходит, для кого, где пользуются, ощущения, эффект, как применить – нужны, это ценная часть карточки. Перед тем как записать догадку, проверить: следует ли она из самого предмета. Совсем натянутое не писать."
 },
 {
  "type": "Правила разбора",
  "text": "Приемы: все, что названо в источнике или комментарии, плюс приемы, которые прямо видны в предмете."
 },
 {
  "type": "Правила разбора",
  "text": "Подпись на другом языке переводить по смыслу и сверять с фото. Пример ошибки: сумочку noho_paipai Claude назвал снеговиком, а это рожок мороженого."
 },
 {
  "type": "Правила разбора",
  "text": "Нормы по числу признаков нет. Задача – ничего важного не потерять и ничего не натянуть. Слишком сухая карточка без догадок теряет смысл."
 },
 {
  "type": "Правила разбора",
  "text": "Что это за предмет, говорить в одном месте. Не пересказывать комментарий Даши своими словами. «На что смотреть» – только если в нем новая мысль."
 },
 {
  "type": "Правила разбора",
  "text": "Конкретные ходы в «Как можно применить» Даше нравятся. Например: найти, что аудитория каждый день делает руками, и встроить держатель в вещь, которую человек и так носит."
 },
 {
  "type": "Правила письма",
  "text": "Писать простым человеческим языком, как живой человек, который знает предмет и говорит с коллегой. Ориентир – «Пиши, сокращай»."
 },
 {
  "type": "Правила письма",
  "text": "Слова в прямом значении. Предметы не живут, решения не вырастают, удивление не рождается. Предмет лежит, стоит, висит, им пользуются. «Где пользуются», а не «где живет»."
 },
 {
  "type": "Правила письма",
  "text": "Глагол лучше существительного, конкретное лучше общего. Без канцелярита («является», «осуществлять», «данный»), без пустых усилителей и красивостей."
 },
 {
  "type": "Правила письма",
  "text": "Только буква «е», никогда «е с двумя точками». Тире только среднее «–»."
 },
 {
  "type": "Правила письма",
  "text": "Предметы называть по типу (термобутылка, кабель-ланьярд), а не каталожными названиями моделей."
 }
];

/* ---------- установка ---------- */

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEET_ID')) {
    Logger.log('Уже установлено. Таблица: https://docs.google.com/spreadsheets/d/' + props.getProperty('SHEET_ID'));
    Logger.log('Код входа: ' + props.getProperty('ACCESS_CODE'));
    return;
  }
  var folder = DriveApp.createFolder('Мерчиндер – банк идей');
  var photos = folder.createFolder('Мерчиндер – фото');
  var ss = SpreadsheetApp.create('Мерчиндер – карточки банка идей');
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  var first = true;
  Object.keys(SHEETS).forEach(function (k) {
    var name = SHEETS[k][0], head = SHEETS[k][1];
    var sh = first ? ss.getSheets()[0].setName(name) : ss.insertSheet(name);
    first = false;
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var pr = ss.getSheetByName(SHEETS.priemy[0]);
  pr.getRange(2, 1, PRIEMY_START.length, 5).setValues(PRIEMY_START.map(function (p) {
    return [p.name, p.what, p.why, p.how, 'Гайд по мерчу и сувенирам из Японии'];
  }));
  var rs = ss.getSheetByName(SHEETS.rules[0]);
  var today = new Date();
  rs.getRange(2, 1, RULES_START.length, 6).setValues(RULES_START.map(function (r, i) {
    return ['r' + (i + 1), today, r.type, r.text, 'пробные карточки v1–v4, 4 декабря 2026', 'да'];
  }));
  var code = Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  props.setProperties({SHEET_ID: ss.getId(), FOLDER_ID: folder.getId(), PHOTOS_ID: photos.getId(), ACCESS_CODE: code});
  Logger.log('Готово. Папка: ' + folder.getUrl());
  Logger.log('Таблица: ' + ss.getUrl());
  Logger.log('Код входа в приложение: ' + code);
}

/* ---------- вход ---------- */

function doGet() {
  return json_({ok: true, app: 'Мерчиндер'});
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    if (!req.code || req.code !== props.getProperty('ACCESS_CODE')) return json_({ok: false, error: 'Неверный код входа'});
    var a = req.action;
    if (a === 'ping') return json_({ok: true});
    if (a === 'list') return json_({ok: true, cards: listCards_(), kinds: KINDS, priemy: listPriemy_()});
    if (a === 'thumbs') return json_({ok: true, thumbs: getThumbs_(req.ids || [])});
    if (a === 'photo') return json_({ok: true, data: getPhoto_(req.fileId)});
    if (a === 'add') return json_({ok: true, card: addCard_(req)});
    if (a === 'process') return json_({ok: true, card: processCard_(req.id)});
    if (a === 'update') return json_({ok: true, card: updateCard_(req.id, req.fields || {})});
    if (a === 'archive') return json_({ok: true, card: updateCard_(req.id, {archived: req.value ? 'да' : ''}, true)});
    if (a === 'comment') return json_(Object.assign({ok: true}, commentCard_(req.id, req.field || '', req.text || '')));
    if (a === 'rules') return json_({ok: true, rules: listRules_()});
    if (a === 'toggleRule') return json_({ok: true, rules: toggleRule_(req.ruleId, req.active)});
    if (a === 'spend') return json_({ok: true, spend: spendSummary_()});
    if (a === 'setThumb') return json_({ok: true, done: setThumb_(req.id, req.thumb || '')});
    if (a === 'import') return json_({ok: true, card: importCard_(req.card || {}, req.photoUrls || [], req.photos || [])});
    if (a === 'savePriem') return json_({ok: true, priemy: savePriem_(req.priem || {})});
    if (a === 'addPhotos') return json_({ok: true, card: addPhotos_(req.id, req.photos || [])});
    if (a === 'brands') return json_({ok: true, brands: listBrands_(), categories: BRAND_CATEGORIES, statuses: BRAND_STATUSES});
    if (a === 'saveBrand') return json_({ok: true, brand: saveBrand_(req.brand || {})});
    if (a === 'importBrands') return json_({ok: true, added: importBrands_(req.brands || [])});
    if (a === 'match') return json_(Object.assign({ok: true}, match_(String(req.query || ''))));
    if (a === 'setPhotos') return json_({ok: true, card: updateCard_(req.id, {photos: (req.photos || []).join(',')}, true)});
    return json_({ok: false, error: 'Неизвестное действие'});
  } catch (err) {
    return json_({ok: false, error: String(err && err.message || err)});
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- таблица ---------- */

function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')); }
function sheet_(k) { return ss_().getSheetByName(SHEETS[k][0]); }

function rowToCard_(row) {
  var c = {};
  FIELDS.forEach(function (f, i) { var v = row[i]; c[f[0]] = (v instanceof Date) ? v.toISOString() : String(v === null || v === undefined ? '' : v); });
  return c;
}

function listCards_() {
  var sh = sheet_('cards'); var n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, FIELDS.length).getValues().map(rowToCard_).filter(function (c) { return c.id; }).reverse();
}

function findRow_(id) {
  var sh = sheet_('cards'); var n = sh.getLastRow();
  if (n < 2) return -1;
  var ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function getCard_(id) {
  var r = findRow_(id); if (r < 0) throw new Error('Карточка не найдена');
  return rowToCard_(sheet_('cards').getRange(r, 1, 1, FIELDS.length).getValues()[0]);
}

function writeCard_(card) {
  var sh = sheet_('cards'); var r = findRow_(card.id);
  var row = FIELDS.map(function (f) { return card[f[0]] === undefined ? '' : card[f[0]]; });
  if (r < 0) sh.appendRow(row); else sh.getRange(r, 1, 1, FIELDS.length).setValues([row]);
}

function updateCard_(id, fields, any) {
  var c = getCard_(id);
  Object.keys(fields).forEach(function (k) { if (any || EDITABLE.indexOf(k) >= 0) c[k] = fields[k]; });
  writeCard_(c); return c;
}

/* ---------- бренды ---------- */

function brandSheet_() {
  var ss = ss_(); var sh = ss.getSheetByName(SHEETS.brands[0]);
  if (!sh) { sh = ss.insertSheet(SHEETS.brands[0]); sh.appendRow(SHEETS.brands[1]); sh.setFrozenRows(1); }
  return sh;
}

function rowToBrand_(row) {
  var b = {};
  BRAND_FIELDS.forEach(function (f, i) { var v = row[i]; b[f[0]] = (v instanceof Date) ? v.toISOString() : String(v === null || v === undefined ? '' : v); });
  return b;
}

function listBrands_() {
  var sh = brandSheet_(); var n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, BRAND_FIELDS.length).getValues().map(rowToBrand_).filter(function (b) { return b.id; });
}

function newBrandId_() {
  return 'br' + Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyMMdd-HHmmss') + '-' + Utilities.getUuid().slice(0, 6);
}

function saveBrand_(b) {
  var sh = brandSheet_(); var n = sh.getLastRow();
  if (!String(b.name || '').trim()) throw new Error('У бренда нет названия');
  if (b.id && n >= 2) {
    var ids = sh.getRange(2, 1, n - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(b.id)) {
      var cur = rowToBrand_(sh.getRange(i + 2, 1, 1, BRAND_FIELDS.length).getValues()[0]);
      BRAND_FIELDS.forEach(function (f) { if (f[0] !== 'id' && f[0] !== 'created' && b[f[0]] !== undefined) cur[f[0]] = b[f[0]]; });
      sh.getRange(i + 2, 1, 1, BRAND_FIELDS.length).setValues([BRAND_FIELDS.map(function (f) { return cur[f[0]]; })]);
      return cur;
    }
  }
  var nb = {}; BRAND_FIELDS.forEach(function (f) { nb[f[0]] = b[f[0]] === undefined ? '' : b[f[0]]; });
  nb.id = newBrandId_(); nb.created = new Date().toISOString(); if (!nb.status) nb.status = 'не писали';
  sh.appendRow(BRAND_FIELDS.map(function (f) { return nb[f[0]]; }));
  return nb;
}

function importBrands_(list) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sh = brandSheet_(); var now = new Date().toISOString();
    var rows = list.map(function (b, i) {
      var nb = {}; BRAND_FIELDS.forEach(function (f) { nb[f[0]] = b[f[0]] === undefined ? '' : b[f[0]]; });
      if (!nb.id) nb.id = 'br' + Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyMMdd-HHmmss') + '-' + ('000' + i).slice(-4) + Utilities.getUuid().slice(0, 4);
      if (!nb.created) nb.created = now; if (!nb.status) nb.status = 'не писали';
      return BRAND_FIELDS.map(function (f) { return nb[f[0]]; });
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, BRAND_FIELDS.length).setValues(rows);
    return rows.length;
  } finally { lock.releaseLock(); }
}

function listPriemy_() {
  var sh = sheet_('priemy'); var n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 4).getValues().map(function (r) { return {name: r[0], what: r[1], why: r[2], how: r[3]}; });
}

function savePriem_(p) {
  var name = String(p.name || '').trim();
  if (!name) throw new Error('У приема нет названия');
  var sh = sheet_('priemy'); var n = sh.getLastRow();
  var key = String(p.oldName || name).trim().toLowerCase();
  if (n >= 2) {
    var names = sh.getRange(2, 1, n - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) {
      if (String(names[i][0]).trim().toLowerCase() === key) {
        sh.getRange(i + 2, 1, 1, 4).setValues([[name, p.what || '', p.why || '', p.how || '']]);
        return listPriemy_();
      }
    }
  }
  sh.appendRow([name, p.what || '', p.why || '', p.how || '', 'Мерчиндер, ' + Utilities.formatDate(new Date(), 'Europe/Moscow', 'd.MM.yyyy')]);
  return listPriemy_();
}

function listRules_() {
  var sh = sheet_('rules'); var n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 6).getValues().map(function (r) {
    return {id: String(r[0]), date: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), type: r[2], text: r[3], from: r[4], active: r[5] === 'да'};
  });
}

function toggleRule_(ruleId, active) {
  var sh = sheet_('rules'); var n = sh.getLastRow();
  var ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(ruleId)) sh.getRange(i + 2, 6).setValue(active ? 'да' : 'нет');
  return listRules_();
}

function addRule_(type, text, from) {
  var sh = sheet_('rules');
  var id = 'r' + (sh.getLastRow());
  sh.appendRow([id, new Date(), type, text, from, 'да']);
  return id;
}

/* ---------- фото ---------- */

function getThumbs_(ids) {
  var sh = sheet_('thumbs'); var n = sh.getLastRow(); var out = {};
  if (n < 2) return out;
  sh.getRange(2, 1, n - 1, 2).getValues().forEach(function (r) { if (ids.indexOf(String(r[0])) >= 0) out[r[0]] = r[1]; });
  return out;
}

function getPhoto_(fileId) {
  return Utilities.base64Encode(DriveApp.getFileById(fileId).getBlob().getBytes());
}

function setThumb_(id, thumb) {
  if (thumb.length > 49000) return false;
  var sh = sheet_('thumbs'); var n = sh.getLastRow();
  if (n >= 2) {
    var ids = sh.getRange(2, 1, n - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) { sh.getRange(i + 2, 2).setValue(thumb); return true; }
  }
  sh.appendRow([id, thumb]);
  return true;
}

// Сохраняет картинку по ссылке на Диск. HEIC и другие форматы, которые не понимают браузер и Claude, переводит в JPEG через превью Google Диска.
function savePhotoFromUrl_(url, baseName) {
  var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('PHOTOS_ID'));
  var res = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true});
  if (res.getResponseCode() >= 400) return '';
  var blob = res.getBlob();
  var type = String(blob.getContentType() || '').toLowerCase();
  var okTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (okTypes.indexOf(type) >= 0) return folder.createFile(blob.setName(baseName + '.' + type.split('/')[1])).getId();
  var orig = folder.createFile(blob.setName(baseName + '-оригинал'));
  var token = ScriptApp.getOAuthToken();
  for (var i = 0; i < 8; i++) {
    Utilities.sleep(3000);
    var th = UrlFetchApp.fetch('https://drive.google.com/thumbnail?sz=w1600&id=' + orig.getId(), {headers: {Authorization: 'Bearer ' + token}, muteHttpExceptions: true});
    if (th.getResponseCode() === 200 && /image\//.test(String(th.getBlob().getContentType()))) {
      return folder.createFile(th.getBlob().setName(baseName + '.jpg')).getId();
    }
  }
  return '';
}

function ogImage_(url) {
  try {
    var ua = /instagram\.com/i.test(url) ? 'facebookexternalhit/1.1' : 'Mozilla/5.0 (Macintosh) Merchinder';
    var r = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': ua}});
    if (r.getResponseCode() >= 400) return '';
    var m = r.getContentText().slice(0, 300000).match(/<meta[^>]+property=["']og:image(?::url)?["'][^>]*content=["']([^"']+)["']/i)
      || r.getContentText().slice(0, 300000).match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
    return m ? decodeHtml_(m[1]) : '';
  } catch (e) { return ''; }
}

function savePhotosB64_(id, photos, start) {
  var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('PHOTOS_ID'));
  return photos.map(function (p, i) {
    return folder.createFile(Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'image/jpeg', id + '-' + (start + i + 1) + '.jpg')).getId();
  });
}

function addPhotos_(id, photos) {
  var c = getCard_(id);
  var ids = String(c.photos || '').split(',').filter(String);
  c.photos = ids.concat(savePhotosB64_(id, photos, ids.length)).join(',');
  writeCard_(c);
  return c;
}

function importCard_(fields, photoUrls, photosB64) {
  var c = {};
  FIELDS.forEach(function (f) { c[f[0]] = ''; });
  Object.keys(fields).forEach(function (k) { if (EDITABLE.indexOf(k) >= 0 || k === 'comment_raw') c[k] = fields[k]; });
  c.id = newId_(); c.created = new Date(); c.status = 'готово';
  if (!c.comment_raw) c.comment_raw = c.comment;
  var urls = photoUrls.slice();
  var ids = savePhotosB64_(c.id, photosB64 || [], 0);
  if (!urls.length && !ids.length && c.url && /^https?:/.test(c.url) && !/instagram\.com|notion\.(so|com)/i.test(c.url)) { var og = ogImage_(c.url); if (og) urls.push(og); }
  urls.forEach(function (u, i) { try { var id = savePhotoFromUrl_(u, c.id + '-' + (i + 1)); if (id) ids.push(id); } catch (e) {} });
  c.photos = ids.join(',');
  writeCard_(c);
  return c;
}

/* ---------- новая запись ---------- */

function newId_() {
  var d = Utilities.formatDate(new Date(), 'Europe/Moscow', 'yyMMdd-HHmmss');
  return 'm' + d + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
}

function addCard_(req) {
  var props = PropertiesService.getScriptProperties();
  var photosFolder = DriveApp.getFolderById(props.getProperty('PHOTOS_ID'));
  var id = newId_();
  var fileIds = [];
  (req.photos || []).forEach(function (p, i) {
    var blob = Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'image/jpeg', id + '-' + (i + 1) + '.jpg');
    fileIds.push(photosFolder.createFile(blob).getId());
  });
  if (req.thumb) sheet_('thumbs').appendRow([id, req.thumb]);
  var c = {};
  FIELDS.forEach(function (f) { c[f[0]] = ''; });
  c.id = id; c.created = new Date(); c.status = 'разбирается';
  c.comment_raw = req.comment || ''; c.comment = req.comment || '';
  c.url = req.url || ''; c.photos = fileIds.join(',');
  c.title = req.url ? 'Новая запись' : 'Новая запись';
  writeCard_(c);
  return getCard_(id);
}


/* ---------- Pinterest ---------- */

function decodeHtml_(s) {
  return String(s || '').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); })
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
}

function pinId_(url) {
  var m = String(url).match(/pinterest\.[a-z.]+\/pin\/(?:[^\/]*--)?(\d+)/i);
  if (m) return m[1];
  if (/pin\.it\//i.test(url)) {
    try {
      var r = UrlFetchApp.fetch(url, {followRedirects: false, muteHttpExceptions: true});
      var loc = r.getHeaders()['Location'] || r.getHeaders()['location'] || '';
      var m2 = String(loc).match(/\/pin\/(?:[^\/]*--)?(\d+)/);
      if (m2) return m2[1];
    } catch (e) {}
  }
  return '';
}

function pinterestInfo_(url) {
  var id = pinId_(url);
  if (!id) return null;
  var r = UrlFetchApp.fetch('https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=' + id, {muteHttpExceptions: true});
  if (r.getResponseCode() !== 200) return null;
  var p = (JSON.parse(r.getContentText()).data || [])[0];
  if (!p) return null;
  var imgs = p.images || {};
  return {
    id: id, title: decodeHtml_(p.title || ''), description: decodeHtml_(p.description || ''),
    board: p.board && p.board.name || '', link: p.link || '',
    big: (imgs['564x'] || imgs['237x'] || imgs['236x'] || {}).url || '',
    small: (imgs['236x'] || imgs['237x'] || {}).url || ''
  };
}

function attachPinterest_(c, info) {
  var props = PropertiesService.getScriptProperties();
  if (info.big && !c.photos) {
    var blob = UrlFetchApp.fetch(info.big).getBlob().setName(c.id + '-pinterest.jpg');
    c.photos = DriveApp.getFolderById(props.getProperty('PHOTOS_ID')).createFile(blob).getId();
  }
  if (info.small && !Object.keys(getThumbs_([c.id])).length) {
    var b = UrlFetchApp.fetch(info.small).getBlob();
    var data = 'data:image/jpeg;base64,' + Utilities.base64Encode(b.getBytes());
    if (data.length < 49000) sheet_('thumbs').appendRow([c.id, data]);
  }
}

/* ---------- Claude ---------- */

function callClaude_(model, system, content, action, maxTokens) {
  var key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!key) throw new Error('Не вставлен ключ Claude API в настройках скрипта');
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {'x-api-key': key, 'anthropic-version': '2023-06-01'},
    payload: JSON.stringify({model: model, max_tokens: maxTokens || 3000, system: system, messages: [{role: 'user', content: content}]})
  });
  var body = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('Claude API: ' + (body.error && body.error.message || res.getResponseCode()));
  var u = body.usage || {};
  var p = PRICES[model] || [0, 0];
  var cost = ((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1]) / 1e6;
  sheet_('spend').appendRow([new Date(), action, model, u.input_tokens || 0, u.output_tokens || 0, Math.round(cost * 10000) / 10000]);
  var text = (body.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  return text;
}

function parseJson_(text) {
  var a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('Claude вернул ответ без JSON');
  return JSON.parse(text.slice(a, b + 1));
}

function rulesText_() {
  return listRules_().filter(function (r) { return r.active; }).map(function (r) { return '- [' + r.type + '] ' + r.text; }).join('\n');
}

function priemyText_() {
  return listPriemy_().map(function (p) { return '- ' + p.name + ': ' + p.what; }).join('\n');
}

function fetchLink_(url) {
  if (!url) return '';
  try {
    var r = UrlFetchApp.fetch(url, {muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'Mozilla/5.0 (Macintosh) Merchinder'}});
    if (r.getResponseCode() >= 400) return 'Ссылка не открылась (код ' + r.getResponseCode() + ').';
    var html = r.getContentText().slice(0, 400000);
    var meta = [];
    var re = /<meta[^>]+(?:property|name)=["'](og:title|og:description|description|twitter:description)["'][^>]*content=["']([^"']*)["']/gi, m;
    while ((m = re.exec(html)) !== null) meta.push(m[1] + ': ' + m[2]);
    var t = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    var body = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 6000);
    return 'Заголовок: ' + (t ? t[1] : '') + '\n' + meta.join('\n') + '\nТекст страницы: ' + body;
  } catch (err) {
    return 'Ссылка не открылась.';
  }
}

var CARD_KEYS = ['kind','title','what','comment','look','apply','tasks','audience','where','senses','effect','priemy','new_priemy','mechanics','lifetime','materials','feasibility','links','source_note'];

function processCard_(id) {
  var c = getCard_(id);
  try {
    var others = listCards_().filter(function (x) { return x.id !== id && x.archived !== 'да' && x.status === 'готово'; })
      .map(function (x) { return '- ' + x.title + ' (' + x.kind + '; приемы: ' + x.priemy + ')'; }).join('\n');
    var system = [
      'Ты заполняешь карточку банка идей Даши Павлюк. Даша ведет бюро аутентичного мерча «Кто это сделал?», придумывает предметы и пишет книгу про мерч.',
      'Банк нужен, чтобы потом по запросу словами находить предметы, приемы и референсы под задачу.',
      'Пиши по-русски.',
      '',
      'Правила, которым ты обязан следовать (их Даша дала в комментариях):',
      rulesText_(),
      '',
      'Словарь приемов Даши (название: что значит):',
      priemyText_(),
      '',
      'Карточки, которые уже есть в банке:',
      others || '(пока нет)',
      '',
      'Верни только JSON без пояснений с полями:',
      'kind – одно из: ' + KINDS.join(', ') + ';',
      'title – название по типу предмета, коротко;',
      'what – факты: из чего сделано, как устроено, размер, где продается, кто сделал. Только то, что видно на фото, в ссылке или есть в комментарии. Пусто, если комментарий Даши уже все объясняет;',
      'comment – комментарий Даши ее словами, исправь только явные ошибки диктовки и пунктуацию, ничего не переписывай. Если комментария нет – пустая строка;',
      'look – новая мысль: на что смотреть, если ее нет в комментарии Даши, иначе пусто;',
      'apply – как можно применить: конкретные ходы для мерча;',
      'tasks, audience, where, senses, effect, mechanics, lifetime, materials, feasibility – строки через запятую; догадки допустимы, но перепроверь каждую, натянутое не пиши, пустое поле лучше натянутого. Цену не придумывай, пиши «цена TBC»;',
      'priemy – приемы из словаря через запятую, точными названиями;',
      'new_priemy – приемы, которых нет в словаре, но которые прямо видны или названы Дашей (ее словами), через запятую, или пусто;',
      'links – названия похожих карточек из банка через запятую, только если связь настоящая;',
      'source_note – откуда запись и открылась ли ссылка, одной строкой. Если на фото скриншот поста из соцсети, укажи автора (ник) и площадку, если они видны на скрине;',
      'crop – только если фото – скриншот поста из соцсети (Instagram, Pinterest, Telegram и т.п.) или страницы, где сама картинка занимает часть экрана: массив объектов {photo: номер фото с нуля, x, y, w, h} – доли от ширины и высоты скриншота (от 0 до 1), где находится сама картинка поста без интерфейса, подписи и кнопок. Если фото не скриншот – пустой массив.',
      'Если фото – скриншот, подпись к посту и текст на скрине считай источником фактов наравне с подписью к ссылке.',
      'Перед ответом перепроверь каждый факт и каждую догадку.'
    ].join('\n');
    var pin = null;
    if (c.url && /pinterest\.|pin\.it\//i.test(c.url)) {
      try { pin = pinterestInfo_(c.url); if (pin) attachPinterest_(c, pin); } catch (e) { pin = null; }
    }
    if (!pin && c.url && !c.photos && /^https?:/.test(c.url) && !/instagram\.com|notion\.(so|com)/i.test(c.url)) {
      try { var og = ogImage_(c.url); if (og) { var fid = savePhotoFromUrl_(og, c.id + '-ссылка'); if (fid) c.photos = fid; } } catch (e) {}
    }
    var content = [];
    String(c.photos || '').split(',').filter(String).slice(0, 4).forEach(function (fid) {
      var blob = DriveApp.getFileById(fid).getBlob();
      content.push({type: 'image', source: {type: 'base64', media_type: blob.getContentType() || 'image/jpeg', data: Utilities.base64Encode(blob.getBytes())}});
    });
    var userText = 'Комментарий Даши (надиктован): ' + (c.comment_raw || '(нет)') + '\nСсылка: ' + (c.url || '(нет)');
    if (pin) userText += '\nЭто пин Pinterest. Фото пина приложено. Название пина: ' + (pin.title || '(нет)') + '\nОписание пина: ' + (pin.description || '(нет)') + '\nДоска Даши: ' + (pin.board || '(нет)') + '\nПервоисточник пина: ' + (pin.link || '(нет)');
    else if (c.url) userText += '\nЧто удалось прочитать по ссылке:\n' + fetchLink_(c.url);
    if (!content.length) userText += '\nФото нет.';
    content.push({type: 'text', text: userText});
    var out = parseJson_(callClaude_(MODEL_CARD, system, content, 'карточка ' + id, 3000));
    CARD_KEYS.forEach(function (k) { if (out[k] !== undefined) c[k] = Array.isArray(out[k]) ? out[k].join(', ') : String(out[k]); });
    c.status = 'готово';
    var crops = Array.isArray(out.crop) ? out.crop.filter(function (r) { return r && r.w > 0.05 && r.h > 0.05; }) : [];
  } catch (err) {
    c.status = 'ошибка: ' + String(err && err.message || err);
  }
  writeCard_(c);
  if (typeof crops !== 'undefined' && crops.length) c._crop = crops;
  return c;
}

/* ---------- комментарии и обучение ---------- */

function commentCard_(id, field, text) {
  var c = getCard_(id);
  var fieldName = '';
  FIELDS.forEach(function (f) { if (f[0] === field) fieldName = f[1]; });
  var cardView = {};
  CARD_KEYS.concat(['url']).forEach(function (k) { cardView[k] = c[k]; });
  var system = [
    'Ты ведешь банк идей Даши Павлюк. Даша оставила комментарий к карточке. Ты должен поправить карточку и понять, есть ли в комментарии общий вывод на будущее.',
    'Пиши по-русски, простым языком.',
    '',
    'Действующие правила:',
    rulesText_(),
    '',
    'Верни только JSON:',
    'changes – объект: ключ поля карточки (из ' + CARD_KEYS.join(', ') + ') → новое полное значение поля. Только поля, которые нужно изменить;',
    'scope – "частное" (правка только этой карточки), "общее" (правило на будущее) или "вопрос" (не ясно, общее ли это);',
    'rule_type – "Правила разбора", "Правила письма" или "Заметки о предметах" (что Даша говорит о том, как работают предметы и что в них ценно); только если scope = "общее";',
    'rule – текст правила одной-двумя фразами, с примером из этой карточки; только если scope = "общее";',
    'question – вопрос Даше, если scope = "вопрос";',
    'reply – одна строка для Даши: что ты изменил и какое правило добавил.'
  ].join('\n');
  var user = 'Карточка (JSON):\n' + JSON.stringify(cardView) + '\n\nКомментарий Даши' + (fieldName ? ' к полю «' + fieldName + '»' : ' к карточке целиком') + ':\n' + text;
  var out = parseJson_(callClaude_(MODEL_CARD, system, [{type: 'text', text: user}], 'комментарий ' + id, 2000));
  var changed = [];
  Object.keys(out.changes || {}).forEach(function (k) {
    if (CARD_KEYS.indexOf(k) >= 0) { c[k] = Array.isArray(out.changes[k]) ? out.changes[k].join(', ') : String(out.changes[k]); changed.push(k); }
  });
  writeCard_(c);
  var ruleId = '';
  if (out.scope === 'общее' && out.rule) ruleId = addRule_(out.rule_type || 'Правила разбора', out.rule, 'комментарий к ' + c.title);
  sheet_('comments').appendRow([new Date(), c.title + ' (' + id + ')', fieldName || 'вся карточка', text, changed.join(', '), ruleId ? (out.rule_type + ': ' + out.rule) : (out.scope || ''), out.reply || '']);
  return {card: c, reply: out.reply || '', scope: out.scope || '', rule: out.rule || '', ruleId: ruleId, question: out.question || ''};
}

/* ---------- подбор ---------- */

function stem_(w) {
  w = String(w).toLowerCase().replace(/\u0451/g, 'е');
  if (w.length <= 4) return w;
  return w.slice(0, Math.max(4, Math.min(w.length - 2, 7)));
}

function stems_(text) {
  var set = {};
  String(text || '').toLowerCase().replace(/\u0451/g, 'е').split(/[^a-zа-я0-9]+/).forEach(function (w) { if (w.length >= 3) set[stem_(w)] = true; });
  return set;
}

var STOP_ = stems_('для что это как или и в на с по из к от до все нужно надо хочу чтобы который которые такой такие очень что-то какой-то');

function terms_(list) {
  var out = {};
  list.forEach(function (t) { Object.keys(stems_(t)).forEach(function (s) { if (!STOP_[s]) out[s] = true; }); });
  return Object.keys(out);
}

// Разбор запроса: Claude превращает его в слова для поиска по банку.
function expandQuery_(query, priemy) {
  var system = [
    'Ты помогаешь искать по банку идей мерча. Банк – карточки на русском: предметы, приемы, механики, материалы, кейсы.',
    'По запросу Даши верни только JSON:',
    'words – 25–40 русских слов и коротких сочетаний для поиска: предметы, материалы, задачи, аудитория, поводы, ощущения, эффекты, синонимы. Без общих слов;',
    'priemy – названия приемов из списка ниже, которые подходят к запросу, точными названиями (до 6);',
    'Список приемов: ' + priemy.map(function (p) { return p.name; }).join('; ')
  ].join('\n');
  var out = parseJson_(callClaude_(MODEL_CARD, system, [{type: 'text', text: query}], 'подбор, разбор запроса', 800));
  return {words: Array.isArray(out.words) ? out.words : [], priemy: Array.isArray(out.priemy) ? out.priemy : []};
}

function scoreText_(fields, terms) {
  var score = 0;
  terms.forEach(function (t) {
    var best = 0;
    fields.forEach(function (f) { if (f[0][t] && f[1] > best) best = f[1]; });
    score += best;
  });
  return score;
}

function cut_(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }

function match_(query) {
  query = query.trim();
  if (!query) throw new Error('Пустой запрос');
  var priemy = listPriemy_();
  var exp = {words: [], priemy: []};
  try { exp = expandQuery_(query, priemy); } catch (e) {}
  var terms = terms_([query].concat(exp.words));
  var expPriemy = exp.priemy.map(function (n) { return String(n).toLowerCase().split(' / ')[0].trim(); }).filter(String);

  var cards = listCards_().filter(function (c) { return c.archived !== 'да' && c.title; });
  var scored = cards.map(function (c) {
    var fields = [
      [stems_(c.title), 3],
      [stems_([c.tasks, c.audience, c.effect, c.where].join(' ')), 2],
      [stems_([c.what, c.comment, c.look, c.apply, c.mechanics, c.materials, c.senses, c.kind].join(' ')), 1]
    ];
    var pr = String(c.priemy || '').toLowerCase();
    var pHits = expPriemy.filter(function (p) { return pr.indexOf(p) >= 0; }).length;
    return {c: c, s: scoreText_(fields, terms) + 2 * pHits, p: pHits};
  });
  scored.sort(function (a, b) { return b.s - a.s; });
  var chosen = {}, pick = [];
  function take(x) { if (!chosen[x.c.id]) { chosen[x.c.id] = true; pick.push(x.c); } }
  scored.filter(function (x) { return x.s > 0; }).slice(0, 110).forEach(take);
  scored.filter(function (x) { return x.p > 0 && !chosen[x.c.id]; }).slice(0, 30).forEach(take);
  // немного карточек без совпадений по словам – для неожиданных ходов
  var rest = scored.filter(function (x) { return !chosen[x.c.id] && x.c.status === 'готово'; });
  for (var i = 0; i < 20 && rest.length; i++) take(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
  var byId = {}; pick.forEach(function (c) { byId[c.id] = c; });

  var brands = listBrands_().map(function (b) {
    return {b: b, s: scoreText_([[stems_(b.name + ' ' + b.category), 2], [stems_(b.what + ' ' + b.notes), 1]], terms)};
  }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 40).map(function (x) { return x.b; });
  var brandById = {}; brands.forEach(function (b) { brandById[b.id] = b; });

  var system = [
    'Ты подбираешь идеи из банка идей Даши Павлюк. Даша ведет бюро аутентичного мерча «Кто это сделал?» и придумывает предметы для клиентов.',
    'По запросу Даши выбери карточки из списка кандидатов и разложи их на три группы:',
    'direct – прямые попадания: прямо отвечают на запрос (до 6);',
    'adjacent – смежные варианты: про соседнюю задачу, аудиторию или формат, но их можно приспособить (до 6);',
    'unexpected – неожиданные ходы: другой предмет или прием, который неочевидно, но по делу решает задачу (до 4).',
    'Одна карточка – только в одной группе. Лучше меньше, чем натянуто: пустая группа лучше слабого варианта.',
    'outside – ровно один вариант не из банка, из твоих знаний: предмет или ход, которого нет среди кандидатов. Если не уверен в фактах – так и пиши.',
    'brands – до 5 брендов из списка брендов, которые подходят к запросу: их можно позвать в коллаборацию или у них заказать. Если подходящих нет – пустой массив.',
    'У каждого варианта why – одна строка: почему он подходит именно к этому запросу. Конкретно, без общих слов.',
    'Пиши по-русски, простым языком, слова в прямом значении (предметы не живут), только «е», тире только среднее «–».',
    '',
    'Правила и заметки Даши:',
    rulesText_(),
    '',
    'Словарь приемов Даши:',
    priemyText_(),
    '',
    'Верни только JSON: {"direct":[{"id":"…","why":"…"}],"adjacent":[…],"unexpected":[…],"outside":[{"title":"…","why":"…"}],"brands":[{"id":"…","why":"…"}]}. id – точно из списков.'
  ].join('\n');
  var lines = pick.map(function (c) {
    return [c.id, c.kind, c.title, 'задачи: ' + cut_(c.tasks, 120), 'для кого: ' + cut_(c.audience, 100), 'эффект: ' + cut_(c.effect, 100), 'приемы: ' + cut_(c.priemy, 120), cut_(c.what || c.comment, 180)].join(' | ');
  });
  var blines = brands.map(function (b) { return [b.id, b.name, b.category, b.city, cut_(b.what, 160)].join(' | '); });
  var user = 'Запрос Даши: ' + query + '\n\nКандидаты из банка (id | вид | название | …):\n' + lines.join('\n') + '\n\nБренды (id | название | категория | город | что делают):\n' + (blines.join('\n') || '(нет подходящих)');
  var out = parseJson_(callClaude_(MODEL_MATCH, system, [{type: 'text', text: user}], 'подбор: ' + cut_(query, 80), 3000));

  var used = {};
  function group(arr) {
    return (Array.isArray(arr) ? arr : []).filter(function (x) { return x && byId[x.id] && !used[x.id] && (used[x.id] = true); })
      .map(function (x) { var c = byId[x.id]; return {id: c.id, title: c.title, kind: c.kind, why: String(x.why || '')}; });
  }
  return {
    query: query,
    direct: group(out.direct),
    adjacent: group(out.adjacent),
    unexpected: group(out.unexpected),
    outside: (Array.isArray(out.outside) ? out.outside : []).slice(0, 2).map(function (x) { return {title: String(x.title || ''), why: String(x.why || '')}; }),
    brands: (Array.isArray(out.brands) ? out.brands : []).filter(function (x) { return x && brandById[x.id]; })
      .map(function (x) { var b = brandById[x.id]; return {id: b.id, name: b.name, category: b.category, city: b.city, why: String(x.why || '')}; }),
    candidates: pick.length
  };
}

/* ---------- расход ---------- */

function spendSummary_() {
  var sh = sheet_('spend'); var n = sh.getLastRow(); if (n < 2) return {total: 0, month: 0, count: 0};
  var now = new Date(); var total = 0, month = 0;
  sh.getRange(2, 1, n - 1, 6).getValues().forEach(function (r) {
    total += Number(r[5]) || 0;
    var d = r[0]; if (d instanceof Date && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) month += Number(r[5]) || 0;
  });
  return {total: Math.round(total * 100) / 100, month: Math.round(month * 100) / 100, count: n - 1};
}
