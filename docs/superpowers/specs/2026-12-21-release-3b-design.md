# Релизный пакет 3B — дизайн

**Дата:** 2026-12-21
**Статус:** утверждён к реализации
**Платформа:** Яндекс.Игры, веб-версия для ПК (itch.io — вторично)
**Связанные документы:** [GDD](../GDD.md), [решения](../../DECISIONS.md), [контент 3A](2026-12-15-release-content-design.md)

---

## 1. Контекст и цель

Пакет 3A довёл игру до релизного объёма: 40 участков, 5 бизнесов, 6 квестов, синергия и мультяшный toon-рендер. Для публикации на Яндекс.Играх не хватает платформенного слоя, монетизации, звукового оформления, обучения и пакета публикации.

Пакет 3B закрывает этот разрыв:

- единый платформенный адаптер с боевой интеграцией Yandex Games SDK и локальной заглушкой для dev/e2e/itch.io;
- добровольная rewarded-реклама и полноэкранная реклама между месяцами с ограничением частоты;
- онлайн-лидерборд с откатом на офлайн-рейтинг;
- процедурная фоновая музыка и новые звуковые эффекты, раздельные громкости;
- контекстное обучение по шагам на HUD с возможностью пропустить или отключить;
- скрипт сборки архива для консоли Яндекс.Игр, стор-ассеты, черновик описания и чек-лист настроек консоли;
- тесты и обновление документации.

Мультиплеер, внутриигровые покупки, облачные сохранения и Play Market в 3B не входят.

## 2. Границы пакета

### Входит

- `src/platform/*`: `PlatformAdapter`, `LocalStubPlatform`, `YandexPlatform`, выбор реализации при сборке.
- Vite-плагин, добавляющий `/sdk.js` в `<head>` только для релизной сборки `VITE_PLATFORM=yandex`.
- Правила показа рекламы (чистые функции), интеграция в `gameStore`, кнопка rewarded в паузе.
- Онлайн-лидерборд `capital` в `Leaderboard.tsx` с кэшем и откатом на локальный рейтинг.
- `Settings`: громкость музыки, громкость эффектов, переключатель обучения; миграция старых настроек.
- `audio.ts`: общие шины, приглушение, новые эффекты `upgrade`, `repair`, `map`, `notify`.
- `music.ts`: процедурная фоновая музыка (`MusicPlayer`) с настроениями `menu`/`day`/`evening`/`night`.
- `src/data/tutorial.ts` и `src/systems/tutorial.ts`: 7 шагов обучения, прогресс в `PlayerState`, карточка на HUD, настройка отключения.
- Платформенные события: `LoadingAPI.ready`, `GameplayAPI.start/stop`, `game_api_pause/resume`, пауза звука при скрытии вкладки.
- `scripts/build-yandex-release.mjs`, `scripts/capture-store-screenshots.mjs`, `store/*`, `docs/PUBLISHING.md`.
- Юнит-тесты новых систем и e2e-сценарии на локальной заглушке.
- Обновление README, GDD, DECISIONS; версия `0.6.0`.

### Не входит

- Внутриигровые покупки (Yandex IAP), облачные сохранения, авторизация по кнопке.
- Мультиплеер, сервер, общий рынок.
- Локализация на другие языки (игра остаётся на русском).
- Play Market и мобильное управление.
- Sticky-баннеры и другие рекламные форматы, кроме fullscreen и rewarded.
- Реальная загрузка в консоль Яндекс.Игр (аккаунта пока нет, загрузка выполняется вручную позже).

## 3. Платформенный слой

### 3.1. Интерфейс

`src/platform/types.ts`:

```ts
export type PlatformKind = 'local' | 'yandex';

export interface FullscreenAdResult {
  shown: boolean;
}

export type RewardedAdOutcome = 'rewarded' | 'closed' | 'error' | 'unavailable';

export interface RewardedAdResult {
  rewarded: boolean;
  outcome: RewardedAdOutcome;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  isPlayer: boolean;
  avatarUrl?: string;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  playerRank: number | null;
}

export interface PlatformAdapter {
  readonly kind: PlatformKind;

  init(): Promise<void>;
  ready(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  onPause(handler: () => void): () => void;
  onResume(handler: () => void): () => void;

  isRewardedAvailable(): boolean;
  showFullscreenAdv(): Promise<FullscreenAdResult>;
  showRewardedVideo(): Promise<RewardedAdResult>;

  isLeaderboardSupported(): boolean;
  submitScore(score: number): Promise<boolean>;
  fetchLeaderboard(): Promise<LeaderboardResult | null>;

  getPlayerName(): Promise<string | null>;
}
```

Выбор реализации — в `src/platform/index.ts`: фабрика `createPlatform()` возвращает `YandexPlatform` при `import.meta.env.VITE_PLATFORM === 'yandex'` и `LocalStubPlatform` во всех остальных случаях. Экспортируется синглтон `platform`. В dev-режиме (`import.meta.env.DEV`) синглтон публикуется в `window.__VALLEY_PLATFORM__` для e2e и ручной проверки.

### 3.2. Локальная заглушка

`LocalStubPlatform` (`src/platform/local.ts`):

- `init()` — no-op, `ready/gameplayStart/gameplayStop` — no-op;
- хранит журнал вызовов `getCalls(): Array<{ method: string; at: number; args?: unknown }>` и умеет `clearCalls()`;
- `showFullscreenAdv()` записывает вызов и возвращает `{ shown: true }`;
- `showRewardedVideo()` записывает вызов и возвращает `{ rewarded: true, outcome: 'rewarded' }`;
- `isRewardedAvailable()` → `true`, `isLeaderboardSupported()` → `false`, `fetchLeaderboard()` → `null`, `submitScore()` записывает вызов и возвращает `true`, `getPlayerName()` → `null`;
- `onPause/onResume` сохраняют обработчики; методы `simulatePause()` и `simulateResume()` позволяют проверить реакцию игры на события платформы в e2e и вручную.

Заглушка не показывает реальную рекламу, не открывает паузу сама по себе и не меняет порядок действий игрока.

### 3.3. Боевой адаптер Yandex

`YandexPlatform` (`src/platform/yandex.ts`) работает с подмножеством SDK, описанным типами в `src/platform/yandexSdk.ts`. Загрузчик SDK по умолчанию берёт `window.YaGames`; если его нет — адаптер переходит в недоступное состояние и пишет `console.warn` (никогда не `console.error`). Все вызовы SDK обёрнуты в `try/catch`, ошибки проглатываются с `warn`.

- `init()`: `const ysdk = await YaGames.init()`. Подписка на `ysdk.on('game_api_pause', ...)` и `ysdk.on('game_api_resume', ...)` с вызовом зарегистрированных обработчиков. Повторная инициализация не создаёт вторую подписку.
- `ready()`: `ysdk.features?.LoadingAPI?.ready?.()` строго один раз.
- `gameplayStart()/gameplayStop()`: `ysdk.features?.GameplayAPI?.start?.()/stop?.()`; адаптер не вызывает метод повторно без смены состояния.
- `isRewardedAvailable()`: `true`, если SDK инициализирован.
- `showFullscreenAdv()`: `ysdk.adv.showFullscreenAdv({ callbacks: { onClose: (wasShown) => resolve({ shown: Boolean(wasShown) }), onError: () => resolve({ shown: false }) } })`. `onClose` вызывается платформой и при ошибке, и при слишком частом вызове. Промис разрешается один раз; синхронное исключение → `{ shown: false }`.
- `showRewardedVideo()`: флаг `rewarded` выставляется только в `onRewarded`; `onClose` разрешает промис как `{ rewarded, outcome: rewarded ? 'rewarded' : 'closed' }`; `onError` → `{ rewarded: false, outcome: 'error' }`. Награда никогда не выдаётся по факту закрытия.
- `isLeaderboardSupported()`: `true` при инициализированном SDK.
- `submitScore(score)`: проверяет `await ysdk.isAvailableMethod('leaderboards.setScore')` (метод возвращает `Promise<boolean>`), затем `ysdk.leaderboards.setScore('capital', Math.max(0, Math.round(score)))`. Для неавторизованных и при ошибках возвращает `false` без шума.
- `fetchLeaderboard()`: проверяет `await ysdk.isAvailableMethod('leaderboards.getEntries')`, затем `ysdk.leaderboards.getEntries('capital', { quantityTop: 10, includeUser: true, quantityAround: 3 })`. Записи маппятся в `LeaderboardEntry`; игрок определяется по совпадению `entry.rank === userRank` (при `userRank > 0`). При ошибке или отсутствии метода возвращает `null` (UI показывает офлайн-рейтинг).
- `getPlayerName()`: `const player = await ysdk.getPlayer({ scopes: false }); const name = await player.getName();` Пустая строка → `null`.

Типы SDK (`YaGamesLike`, `YsdkLike`, `LeaderboardEntriesResponse` и т. п.) описываются локально: внешний пакет `@yandex-games/sdk` не подключается, размер бандла не растёт.

### 3.4. Подключение SDK и сборка

- `vite.config.ts`: Vite-плагин `yandexSdk()` при `VITE_PLATFORM === 'yandex'` через `transformIndexHtml` добавляет в `<head>` строку `<script src="/sdk.js"></script>` перед модульным скриптом. Сам файл `sdk.js` в репозиторий и архив не кладётся — его отдаёт сервер Яндекса.
- При обычной сборке и dev-сервере плагин ничего не добавляет.
- `import.meta.env.VITE_PLATFORM` типизируется в `src/vite-env.d.ts`.

## 4. Монетизация

### 4.1. Правила (чистые функции)

`src/systems/ads.ts`:

```ts
export interface FullscreenAdHistory {
  lastShownCycle: number | null;
  lastShownAt: number | null;
}

export const FULLSCREEN_MIN_CYCLE = 3;
export const FULLSCREEN_CYCLE_INTERVAL = 3;
export const FULLSCREEN_COOLDOWN_MS = 120_000;

export function shouldShowFullscreenAd(
  history: FullscreenAdHistory,
  ctx: { summaryCycle: number; final: boolean; now: number },
): boolean;

export function recordFullscreenShown(
  history: FullscreenAdHistory,
  summaryCycle: number,
  now: number,
): FullscreenAdHistory;

export function canClaimRewardedAd(
  player: Pick<PlayerState, 'rewardedAdCycle'>,
  cycle: number,
): boolean;

export function applyRewardedAp(player: PlayerState, cycle: number): PlayerState;
```

Правила fullscreen:

- никогда в финале партии (`final === true`);
- не раньше 3-го завершённого месяца (`summaryCycle >= 3`);
- не чаще раза в 3 завершённых месяца (`summaryCycle - lastShownCycle >= 3`);
- не чаще раза в 2 минуты реального времени (`now - lastShownAt >= 120_000`).

История хранится в `localStorage` под ключом `valley-of-tycoons-ads` (`readAdHistory`, `saveAdHistory`, `resetAdHistory`); повреждённые данные заменяются пустой историей. `resetAdHistory()` вызывается при старте новой игры и полном вайпе. В снимок сохранения история не входит.

Rewarded: награда доступна, если `player.rewardedAdCycle !== cycle`. `applyRewardedAp` начисляет `+1 AP` и ставит `rewardedAdCycle = cycle`; повторный вызов в том же цикле возвращает игрока без изменений.

### 4.2. Fullscreen между месяцами

Точка вызова — закрытие нефинальной сводки месяца в `closeOverlay`. В `MonthSummary` подпись кнопки остаётся «Продолжить».

- Если правило не разрешает показ, сводка закрывается синхронно, как раньше.
- Если разрешает: `adBusy = true` (сводка остаётся открытой, игра на паузе, звук приглушён), вызывается `platform.showFullscreenAdv()`.
- По завершении: если `shown === true`, история обновляется; сводка закрывается, `adBusy = false`. Если `shown === false` — сводка закрывается сразу, без задержки и без повторных попыток.
- Пока `adBusy`, повторный вызов `closeOverlay` игнорируется; кнопки сводки показывают состояние «Реклама…» и disabled.
- В финальной сводке реклама не показывается; возврат в меню работает как раньше.

### 4.3. Rewarded в меню паузы

В `PauseMenu` в блоке действий появляется кнопка:

- доступна: «Смотреть рекламу: +1 AP»;
- уже получена в этом месяце: «Награда за рекламу уже получена» (disabled);
- идёт показ: «Реклама…» (disabled);
- платформа не поддерживает rewarded: кнопка не отображается.

Действие стора `requestRewardedAd()`:

1. Проверяет `screen === 'game'`, `!adBusy`, `canClaimRewardedAd`, `platform.isRewardedAvailable()`.
2. Ставит `adBusy = true`, вызывает `platform.showRewardedVideo()`.
3. При `rewarded === true` и неизменившемся цикле начисляет `+1 AP` через `applyRewardedAp`, показывает тост «Награда за рекламу: +1 AP.» и звук, сохраняет игру.
4. При `outcome === 'closed'` — тост «Реклама закрыта без награды.»; при `error`/`unavailable` — «Реклама сейчас недоступна. Попробуйте позже.». AP не меняется.
5. В `finally` сбрасывает `adBusy = false`.

Награда не обязательна для прогресса: все квесты, бизнесы и цель капитала достижимы без рекламы. Лимит — один раз в игровой месяц; счётчик хранится в `PlayerState.rewardedAdCycle` и сохраняется вместе с партией (старые снимки получают `null`).

### 4.4. Состояние `adBusy`

`adBusy: boolean` добавляется в `GameStore` (в снимок не пишется). Пока `adBusy === true`: звук приглушается, `GameplayAPI.stop()` вызывается через платформенный мост.

## 5. Лидерборд

- В `finishMonth` после расчёта сводки и награды за капитал вызывается `void platform.submitScore(summary.capital)` (без ожидания, ошибки игнорируются).
- `Leaderboard.tsx` при открытии:
  - если `platform.isLeaderboardSupported()` — пытается получить онлайн-таблицу через кэш `src/systems/leaderboardCache.ts` (TTL 60 секунд, ключ — `platform.kind`); пока данных нет или при `null` показывает прежний офлайн-рейтинг с тремя соседями;
  - при наличии онлайн-результата показывает таблицу `entries` (место, имя, капитал, подсветка `isPlayer`), место берётся из `playerRank` или записи игрока, подзаголовок «Онлайн-рейтинг Яндекс.Игр по капиталу.»;
  - офлайн-режим сохраняет прежний подзаголовок и логику.
- Кэш сбрасывается по истечении TTL и принудительно после успешного `submitScore` (чтобы новый результат попал в таблицу при следующем открытии).
- `Leaderboard` не показывает ошибок, если платформа вернула `null`.

## 6. Звук и музыка

### 6.1. Аудиошины и эффекты

`src/systems/audio.ts`:

- общий `AudioContext` и общая мастер-шина `masterGain` → `destination`; экспортируются `getAudioContext()` и `getMasterGain(ctx)` для музыкального плеера;
- `setAudioMuted(muted)` плавно переводит мастер-шину в 0/1 и запоминает флаг; `playSound` при выключенном звуке не создаёт узлы;
- `SoundName` расширяется: `upgrade` (восходящее арпеджио), `repair` (два коротких удара), `map` (мягкий «бумажный» свист), `notify` (двухнотный сигнал);
- существующие 12 звуков не меняются;
- в сторе: `upgradeBusiness` → `upgrade`, `repairBusiness` → `repair`, открытие/закрытие карты (`openOverlay('map')` и `Tab`) → `map`; `notify` с тоном `info` проигрывает `notify` (если звук не дублирует явный `sfx`); «Сохранить сейчас», загрузка партии и возврат в меню получают `notify`;
- шаги, прыжок, приземление и клик факела продолжают использовать `settings.volume`.

### 6.2. Процедурная музыка

`src/systems/music.ts` + чистые функции настроения:

```ts
export type MusicMood = 'menu' | 'day' | 'evening' | 'night';

export function musicMood(screen: Screen, cycleTime: number): MusicMood;
export function musicMoodGain(mood: MusicMood): number;
export function musicDuckFactor(overlayOpen: boolean): number;
```

- `menu` — главное меню и экран смерти; в игре порог берётся по доле цикла (как `dayPart`): `< 0.18` и `< 0.45` — `day`, `< 0.62` — `evening`, иначе `night`.
- Громкость настроения: `day` и `menu` — 1.0, `evening` — 0.75, `night` — 0.55. При открытой панели (`overlay !== null`) музыка дополнительно приглушается множителем 0.35.
- `MusicPlayer` — синглтон на общем `AudioContext`:
  - темп 84 BPM, размер 4/4, шаг — восьмая нота, цикл из 4 тактов (32 шага);
  - аккордовая последовательность Am – F – C – G; пэд (трезвучие, плавная атака), бас (корень на 1-ю и 3-ю доли), щипковая мелодия по тонам аккорда с эхом (линия задержки с обратной связью);
  - планировщик `setInterval` ~100 мс с упреждающим окном 0.25 с; все ноты подключаются к шине музыки → мастер-шине;
  - `menu`/`day` — пэд + бас + мелодия; `evening` — пэд + бас + редкая тихая мелодия; `night` — пэд + бас без мелодии и тише;
  - `start()` вызывается после первого жеста пользователя (`pointerdown`/`keydown`), `setMood`, `setVolume`, `setDucked`, `stop()`; при `setVolume(0)` ноты не планируются;
  - ноль внешних файлов, все осцилляторы создаются на лету.
- Интеграция в `App.tsx`: селекторы стора дают настроение, `overlay !== null` и `settings.musicVolume`; эффект обновляет плеер. Первый `pointerdown` (и `keydown` для клавиатурных игроков) запускает `resumeAudio()` и `musicPlayer.start()`.
- Приглушение всего звука (`setAudioMuted(true)`): показ рекламы (`adBusy`), событие `game_api_pause`, скрытие вкладки (`visibilitychange` → `hidden`). При снятии этих условий звук возвращается.

### 6.3. Настройки

`Settings`:

```ts
export interface Settings {
  sensitivity: number;
  volume: number;        // громкость эффектов, 0..1, по умолчанию 0.45
  musicVolume: number;   // громкость музыки, 0..1, по умолчанию 0.4
  quality: QualityLevel;
  tutorialEnabled: boolean; // по умолчанию true
}
```

`sanitizeSettings` добивает отсутствующие поля значениями по умолчанию (миграция старых настроек без смены ключа `valley-of-tycoons-settings`), ограничивает громкости диапазоном 0..1 и приводит `tutorialEnabled` к boolean.

`SettingsPanel`:

- «Громкость звуков» (бывшая «Громкость звука»);
- «Громкость музыки»;
- переключатель «Обучающие подсказки» (checkbox/switch);
- кнопка сброса возвращает `sensitivity: 1, volume: 0.45, musicVolume: 0.4, tutorialEnabled: true` (качество не трогает, как и раньше);
- подзаголовок панели обновляется под новые настройки.

## 7. Обучение

### 7.1. Шаги

`src/data/tutorial.ts`:

```ts
export const TUTORIAL_COMPLETE = 7;

export type TutorialStepId =
  | 'move'
  | 'talk_nikita'
  | 'workshop'
  | 'first_plot'
  | 'first_business'
  | 'second_business'
  | 'capital';
```

| # | ID | Заголовок | Текст | Когда завершён |
|---|---|---|---|---|
| 0 | `move` | Осмотритесь | WASD — движение, Shift — бег, Space — прыжок, мышь — камера. Пройдитесь по площади. | пройдено ≥ 5 м или `questStage >= 1` |
| 1 | `talk_nikita` | Найдите Никиту | Никита ждёт на площади. Подойдите и нажмите E, чтобы поговорить. | `questStage >= 1` |
| 2 | `workshop` | Мастерская деда | Она у площади. Осмотрите её: восстановите или продайте материалы. | `questStage >= 2` |
| 3 | `first_plot` | Первый участок | Подойдите к свободному участку, нажмите E и купите его за 1 AP. | `questStage >= 3` или есть участок |
| 4 | `first_business` | Постройте бизнес | На своём участке нажмите B и выберите бизнес. Кофейня — самый доступный старт. | есть хотя бы один бизнес игрока |
| 5 | `second_business` | Вторая точка и синергия | Постройте второй бизнес. Открытая пекарня даёт +10% кофейням, бар — +10% отелям. | бизнесов игрока ≥ 2 или `questStage >= 5` |
| 6 | `capital` | Путь к $10 000 | Наращивайте капитал и завершайте месяцы. Следите за голодом и энергией: сон и еда защищают доход. | `questStage >= 6` |

У карточки две кнопки: «Понятно» (завершить текущий шаг) и «Отключить подсказки» (выключить настройку `tutorialEnabled`).

### 7.2. Логика

`src/systems/tutorial.ts`:

```ts
export interface TutorialContext {
  questStage: number;
  ownedPlots: number;
  ownedBusinesses: number;
  walked: number;
}

export function tutorialStepDef(step: number): TutorialStepDef | null;
export function isTutorialStepSatisfied(step: number, ctx: TutorialContext): boolean;
export function resolveTutorialStep(currentStep: number, ctx: TutorialContext): number;
export function sanitizeTutorialStep(raw: unknown): number;
```

- `resolveTutorialStep` последовательно продвигает шаг, пока текущий удовлетворён условию; после шага 6 возвращает `TUTORIAL_COMPLETE`.
- `sanitizeTutorialStep`: отсутствующее/нечисловое значение (старый сейв) → `TUTORIAL_COMPLETE` («обучение пройдено», подсказок нет); число округляется и ограничивается 0..7.
- Прогресс хранится в `PlayerState.tutorialStep` (сохраняется в снимке, версия снимка остаётся 1). Новый игрок получает `0`; полный вайп начинает обучение заново.
- `PlayerState.rewardedAdCycle: number | null` добавляется рядом; `hydratePlayer` добивает оба поля для старых снимков.

Точки синхронизации в `gameStore`:

- после действий, меняющих прогресс (`chooseDialogue`, `buyPlot`/`maybeFinishFirstDeal`, `buildBusiness`, `finishMonth`), вызывается `withTutorial(player)`;
- в `advance` при `tutorialStep === 0` накапливается пройденная дистанция (runtime-переменная, сбрасывается при новой игре и переходе шага); при достижении 5 м шаг продвигается;
- `completeTutorialStep()` завершает текущий шаг вручную (с последующей авто-синхронизацией);
- `continueGame` использует `hydratePlayer`; переключатель `tutorialEnabled` только скрывает/показывает карточку, не сбрасывая прогресс.

### 7.3. Карточка на HUD

`TutorialCard` внутри `Hud.tsx` (или отдельный `src/ui/TutorialCard.tsx`) отображается при `screen === 'game'`, `overlay === null`, `settings.tutorialEnabled === true` и `tutorialStep < TUTORIAL_COMPLETE`:

- заголовок «Обучение · шаг N из 7», название шага, текст, кнопки «Понятно» и «Отключить подсказки»;
- позиция — верхняя центральная часть HUD, не перекрывает карточку игрока и карточку квеста на 1280×720 и 1920×1080;
- карточка не модальная, не перехватывает клавиатуру и не мешает управлению/кликам по сцене (кнопки кликабельны, остальная область — нет);
- стили `.tutorial-card` в `styles.css` в палитре HUD.

## 8. Платформенный мост в приложении

`App.tsx` (эффекты) и `gameStore`:

- **Инициализация:** при монтировании `await platform.init()`, затем `refreshSaveInfo()`, затем `platform.ready()` (один раз, только когда меню готово к взаимодействию, без таймеров).
- **Имя игрока:** `MainMenu` при монтировании запрашивает `platform.getPlayerName()` и, если имя получено, подставляет его в поле «Имя персонажа» (обрезка до 18 символов), не перетирая ввод пользователя.
- **GameplayAPI:** подписка на стор отслеживает `screen === 'game' && overlay === null && !adBusy`; переход в активное состояние → `gameplayStart()`, выход → `gameplayStop()`. При скрытии вкладки → `gameplayStop()`, при возврате — `gameplayStart()`, если игра активна.
- **`game_api_pause`:** `setAudioMuted(true)`; если `screen === 'game' && overlay === null` — `togglePause()` (открывается пауза, геймплей останавливается). **`game_api_resume`:** `setAudioMuted(false)`; игра остаётся на паузе до действия игрока.
- **Видимость вкладки:** `hidden` → сохранение (как сейчас) + `setAudioMuted(true)` + `gameplayStop()`; `visible` → снять приглушение (если нет других причин) и возобновить геймплей при активном состоянии.
- **Реклама:** `adBusy === true` приглушает звук и останавливает геймплей; после закрытия — восстанавливает.
- **Фокус/блюр:** существующая очистка клавиш в `Game` сохраняется.

В `GameStore` добавляются `audioMuted` (эффективное состояние приглушения от платформы/вкладки), `setAudioMuted(muted)`, `adBusy`; оба не попадают в снимок сохранения.

## 9. Пакет публикации

### 9.1. Скрипт релизной сборки

`scripts/build-yandex-release.mjs` (`npm run release:yandex`), без новых зависимостей:

1. Запускает `npm run build` с `VITE_PLATFORM=yandex`.
2. Проверяет `dist/index.html`: есть `<script src="/sdk.js"></script>` в `<head>`, подключён собранный модуль, нет ссылок на dev-сервер.
3. Проверяет файлы `dist`: нет пробелов и кириллицы в относительных путях, нет файла `sdk.js`, есть `index.html` и `favicon.svg`; суммарный распакованный размер ≤ 20 МБ.
4. Пишет `release/valley-of-tycoons-yandex.zip`: минимальный ZIP-писатель на Node (`zlib.deflateRawSync`, CRC32, локальные заголовки, центральный каталог, EOCD, UTF-8 флаг), файлы кладутся от корня архива.
5. Печатает сводку: число файлов, размер `dist`, размер архива; при нарушении проверок завершается с кодом 1 и понятным сообщением.

`release/` добавляется в `.gitignore`. `npm run build` без переменной остаётся локальной сборкой (без SDK).

### 9.2. Стор-ассеты

Каталог `store/`:

- `store/icon-512.png` — иконка 512×512, иллюстрация в toon-стиле (не скриншот): солнце, холмы, уютные домики долины, река, без мелкого текста;
- `store/cover-800x470.png` — обложка 800×470 в том же стиле и палитре, с узнаваемым названием или знаком «ДМ»;
- `store/screenshots/01-bakery-bar.png`, `02-construction.png`, `03-map.png`, `04-night.png` — 4 скриншота 1920×1080 из реального геймплея (пекарня/бар, стройка, карта, ночь).

Скриншоты снимаются скриптом `scripts/capture-store-screenshots.mjs` (Playwright, dev-сервер или preview, состояние задаётся через `__VALLEY_GAME__`/`__VALLEY_SCENE__`, HUD без лишних тостов). Иконка и обложка создаются в toon-стиле (SVG/Canvas-исходник или сгенерированное изображение) и коммитятся в `store/`.

### 9.3. Документация публикации

`docs/PUBLISHING.md`:

- название, краткое и полное описание, «Как играть», категории, ключевые слова, возрастная маркировка;
- таблица ассетов `store/*` с размерами и назначением;
- чек-лист консоли: черновик, платформы (десктоп), язык (русский), реклама (fullscreen + rewarded), лидерборд `capital` (числовой, сортировка по убыванию), облачные сохранения выключены, покупки выключены;
- порядок сборки (`npm run release:yandex`) и загрузки архива `release/valley-of-tycoons-yandex.zip`;
- проверка в debug-панели Яндекса: `LoadingAPI.ready`, `GameplayAPI`, `game_api_pause/resume`, fullscreen, rewarded, лидерборд (при наличии лидерборда в консоли);
- известные ограничения (локальный режим без SDK, лидерборд требует авторизации для записи).

### 9.4. Версия и документация репозитория

- `package.json`: версия `0.6.0`; футер главного меню — `v0.6.0`.
- `README.md`: новые возможности, управление, тесты, релизная сборка, ссылка на `docs/PUBLISHING.md`.
- `docs/DECISIONS.md`: раздел про 3B (платформа, реклама, звук, обучение, публикация), актуализация списка отложенного.
- `docs/GDD.md`: краткая пометка о релизном объёме 3B в разделе этапов (без переписывания исторических разделов).

## 10. Тестирование

### Юнит-тесты (Vitest)

- `tests/platform.test.ts`:
  - `LocalStubPlatform`: журнал вызовов, результаты рекламы, `simulatePause/Resume`, лидерборд `null`;
  - `YandexPlatform` с фейковым SDK: `init` вызывает `YaGames.init`, `ready` вызывает `LoadingAPI.ready` один раз, `gameplayStart/Stop` без дублей, события паузы/возобновления, fullscreen `onClose(true/false)` и `onError`, rewarded: награда только по `onRewarded`, закрытие без награды → `closed`, ошибка → `error`, синхронный throw не роняет игру, `isAvailableMethod` как Promise, `submitScore`/`fetchLeaderboard` (успех, недоступно, ошибка, маппинг `isPlayer` по `userRank`), `getPlayerName` (имя/пусто);
  - выбор реализации `createPlatform` по `VITE_PLATFORM`.
- `tests/ads.test.ts`: правила fullscreen (месяцы 1–2 — нет, 3 — да, финал — нет, интервал 3 месяца, кулдаун 2 минуты, битая история), `recordFullscreenShown`, `resetAdHistory`, rewarded (первый раз — да, повтор в том же цикле — нет, новый цикл — да, `applyRewardedAp` идемпотентен).
- `tests/tutorial.test.ts`: 7 шагов, условия завершения каждого, авто-пропуск уже выполненных шагов, завершение после 6, `sanitizeTutorialStep` (старый сейв → 7, мусор → 7, границы 0..7), `hydratePlayer` для старого снимка (обучение пройдено, `rewardedAdCycle: null`).
- `tests/music.test.ts`: `musicMood` для меню/экрана смерти и фаз цикла, `musicMoodGain` (`night < evening < day`), `musicDuckFactor`, структура паттерна (32 шага, аккорды, наличие баса/пэда, отсутствие мелодии ночью).
- `tests/settings.test.ts`: `sanitizeSettings` мигрирует старые настройки (нет `musicVolume`/`tutorialEnabled`), ограничивает диапазоны, `DEFAULT_SETTINGS` полные.

### E2E (Playwright, `e2e/release-3b.spec.ts`)

- новая игра показывает карточку обучения «Осмотритесь»; «Понятно» переводит на «Найдите Никиту»; ходьба ~5 м автоматически переводит шаг; «Отключить подсказки» скрывает карточку, настройка в панели возвращает её;
- старый сейв без `tutorialStep`/`tutorialEnabled` загружается без карточки обучения и с настройками по умолчанию;
- rewarded: пауза → «Смотреть рекламу: +1 AP» → AP +1, кнопка disabled, в журнале заглушки есть `showRewardedVideo`; после смены месяца кнопка снова активна;
- fullscreen: на 1-м месяце «Продолжить» не вызывает рекламу; на 3-м (при корректном состоянии) вызывает `showFullscreenAdv`, сводка закрывается; в финале рекламы нет;
- лидерборд: открывается, показывает офлайн-таблицу без ошибок;
- настройки: ползунки громкости музыки и звуков и переключатель обучения сохраняются в `localStorage`;
- существующие 12 e2e-тестов остаются зелёными, ошибок в консоли нет.

### Сборки и проверки

- `npm test` — зелёный.
- `npm run build` — локальная сборка без `/sdk.js`.
- `npm run test:e2e` — все тесты зелёные.
- `npm run release:yandex` — архив создан, проверки пройдены, распакованный размер и архив < 20 МБ; `index.html` в архиве подключает `/sdk.js`; `sdk.js` в архиве отсутствует.
- Ручная проверка в preview: меню, музыка после первого клика, переключение настроения день/вечер/ночь, пауза приглушает музыку, рекламные заглушки не ломают поток игры.

## 11. Критерии приёмки

- В локальной сборке (dev/e2e/itch.io) всё работает без SDK: реклама и rewarded эмулируются заглушкой, лидерборд офлайн.
- Релизная сборка `npm run release:yandex` добавляет только `<script src="/sdk.js"></script>` в `index.html`, не содержит копии SDK и укладывается в 20 МБ.
- `YandexPlatform` соблюдает требования SDK: `LoadingAPI.ready` один раз, `GameplayAPI` по состоянию игры, реакция на `game_api_pause/resume`, награда только по `onRewarded`, ошибки не роняют игру и не пишут `console.error`.
- Fullscreen-реклама показывается не раньше 3-го месяца, не чаще раза в 3 месяца и 2 минуты, никогда в финале; rewarded — добровольно, +1 AP, раз в игровой месяц, с сохранением в партии.
- Музыка процедурная, без внешних файлов; громкости эффектов и музыки раздельны; звук глушится при рекламе, платформенной паузе и скрытии вкладки.
- Обучение проходит по 7 шагам, не блокирует управление, пропускается и отключается; старые сохранения не видят подсказок.
- В `store/` есть иконка 512×512, обложка 800×470 и 4 скриншота 1920×1080; `docs/PUBLISHING.md` содержит тексты и чек-лист консоли.
- `npm test`, `npm run build`, `npm run test:e2e`, `npm run release:yandex` зелёные; размер `dist` и архива в пределах лимита.

## 12. Риски

| Риск | Смягчение |
|---|---|
| SDK Яндекса недоступен локально или изменит API | Типы SDK локальные, все вызовы в try/catch с warn, заглушка по умолчанию, тесты на фейковом SDK |
| Реклама ломает поток игры или существующие e2e | Правила частоты чистыми функциями, на 1-м месяце и в финале показа нет, заглушка не открывает паузу, e2e на заглушке |
| Награда rewarded выдаётся без просмотра | Награда только по `onRewarded`, идемпотентность по `rewardedAdCycle`, юнит-тесты |
| Процедурная музыка раздражает или грузит CPU | Низкая громкость, планировщик с малым окном, отдельная громкость и приглушение, ночью без мелодии |
| Обучение мешает управлению или старым сейвам | Карточка не модальная, кнопки только на карточке, старые сейвы получают «пройдено», отключение в настройках |
| Лидерборд требует лидерборд в консоли и авторизацию | Откат на офлайн-рейтинг при любой ошибке, кэш запросов, чек-лист в PUBLISHING.md |
| Архив релиза превышает 20 МБ или содержит лишнее | Проверки в скрипте сборки, deflate-сжатие, отсутствие внешних ассетов и SDK в архиве |
| Иконка/обложка не проходят модерацию | Иллюстрации в стиле игры без скриншотов и мелкого текста, размеры по требованиям консоли |
