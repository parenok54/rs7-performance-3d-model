// The game is written in Russian; this table gives the English wording of every line on screen.
const EN={
'Ашуу':'Ashuu','Ночь, минус двадцать один. Наверху перевал, внизу огни юрт, а между ними заснеженная дорога и твоя RS 7.':'Night, minus twenty-one. A pass above, yurt lights below, and between them a snowbound road and your RS 7.',
'Подъём':'The climb','2,5 км на время':'2.5 km against the clock','2,5 км, рекорд ':'2.5 km, best ','Без конца':'Endless','Едешь, сколько хочешь':'Drive as long as you like','Рекорд ':'Best ',
'Дорога ':'Road ','Другая':'Another','Скопировать код':'Copy code','Скопировано':'Copied','Нажми Ctrl+C':'Press Ctrl+C','Графика ':'Graphics ','Высокая':'High','Средняя':'Medium','Лёгкая':'Light','Кузов ':'Paint ','Белый':'White','Чёрный':'Black','Серый':'Grey','Красный':'Red','Язык ':'Language ',
'Кто сделал модель':'Model credits','Кузов и звук выхлопа: мод Audi RS7 C8 от J.mods. Салон: 2020 Audi RS7 Sportback, Ddiaz Design, CC BY-NC-SA 4.0. Колёса: Pisano Industries, CC BY 4.0. Упрощено для игры. Неофициальный фан-проект без связи с AUDI AG.':'Body and exhaust sound: Audi RS7 C8 mod by J.mods. Cabin: 2020 Audi RS7 Sportback, Ddiaz Design, CC BY-NC-SA 4.0. Wheels: Pisano Industries, CC BY 4.0. Simplified for the game. Unofficial fan project, not affiliated with AUDI AG.',
'Пауза':'Pause','Ехать дальше':'Keep driving','Начать заново':'Start over','Громкость ':'Volume ','Музыка ':'Music ','В меню':'Menu','Ещё раз':'Again','Новая дорога':'New road','В студию':'Back to studio',
'Звук':'Sound','Без звука':'Muted','Камера':'Camera','Экран':'Full screen','км/ч':'km/h',' км/ч':' km/h',' м':' m',' из 2500 м':' of 2500 m',
' газ и тормоз ':' gas and brake ',' руль ':' steer ','Пробел':'Space',' ручник':' handbrake',' заново ':' restart ',' камера ':' camera ',' музыка ':' music ',' дворники ':' wipers ',' аварийка ':' hazards ',' скрыть ':' hide ',' кадры':' fps',
'Влево':'Left','Вправо':'Right','Ручник':'Handbrake','Тормоз':'Brake','Газ':'Gas','Жми W':'Press W',
'Новый рекорд':'New best','Перевал взят':'Pass conquered','Дальше только вниз, к огням долины.':'All downhill from here, towards the valley lights.','Чисто, ни одного сильного удара. Дальше только вниз, к огням долины.':'Clean run, not one hard hit. All downhill from here, towards the valley lights.','Время':'Time','Путь':'Distance','Макс.':'Top','Удары':'Hits',
'Снег держит':'Snow grips','Скользко':'Slippery','Лёд':'Ice','Дальше лёд':'Ice ahead','Дорога становится скользкой':'The road is getting slippery',
'Дворники включены':'Wipers on','Дворники выключены':'Wipers off','Музыка включена':'Music on','Музыка выключена':'Music off','Ашуу, 3180 м':'Ashuu, 3180 m','Сейчас':'Now','около ':'about ',
'Снегопад':'Snowfall','Свежий снег тянет колёса':'Fresh snow drags at the wheels','Метель':'Blizzard','Ветер сносит, видно хуже':'Crosswind, poor visibility','Заносы на дороге':'Snowdrifts','Пробивай их прямо и с ходу':'Hit them straight and fast','Фонари погасли':'Lights out','Только твои фары':'Only your headlights',
'Загрузка ':'Loading ',' МБ':' MB','Не загрузилось':'Could not load','Модель машины не загрузилась. Обнови страницу, чтобы попробовать ещё раз.':'The car model did not load. Reload the page to try again.','Не удалось запустить 3D. Открой игру в Chrome или Edge и включи аппаратное ускорение в настройках браузера.':'Could not start 3D. Open the game in Chrome or Edge and turn on hardware acceleration in the browser settings.',
' к/с, худший кадр ':' fps, worst frame ',' мс, ':' ms, ','Ночной перевал':'Night drive'};
const root=document.documentElement,q=new URLSearchParams(location.search).get('lang');let saved=null;try{saved=localStorage.getItem('ashuu.lang')}catch{}
export let lang=[q,saved,root.dataset.lang].find(v=>v==='en'||v==='ru')||'ru';
export const tr=s=>lang==='en'?EN[s]??s:s;
const nodes=[];{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,k=n.data.replace(/\u00a0/g,' ');if(/[А-Яа-яЁё]/.test(k)&&!/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName))nodes.push([n,n.data,EN[k]])}}
export function setLang(l){lang=l;root.lang=l;for(const[n,ru,en]of nodes)n.data=l==='en'?en??ru:ru;for(const e of document.querySelectorAll('[data-title]'))document.title=e.dataset[l]}
export const missing=()=>nodes.filter(n=>!n[2]).map(n=>n[1]);
