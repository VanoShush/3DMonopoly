# Графика и атмосфера — дизайн (версия 0.8.0)

**Дата:** 2026-12-29
**Основа:** 12 графических приёмов из видео (на примере машины и дороги), адаптированных под «Долину Магнатов» (Three.js 0.180, toon-палитра, процедурные ассеты, бюджет 60 FPS).
**Связанные документы:** `docs/DECISIONS.md` §13, `docs/GDD.md` (раздел 0.8.0), `docs/superpowers/plans/2026-12-29-visual-fx.md`.

## 1. Цель

Добавить игре кинематографичный визуальный слой, не ломая toon-стиль, геймплей, сохранения и бюджеты производительности:

- порог-предохранитель `check:perf`: draw calls ≤ 360, треугольники ≤ 500k, средний FPS ≥ 45, p95 кадра ≤ 34 мс (1920×1080, Medium);
- новые эффекты отключаются или упрощаются на Low;
- никаких новых внешних ассетов и сетевых запросов: всё процедурное (Canvas/DataTexture/шейдеры);
- 23 e2e-теста и все юнит-тесты зелёные, `tsc` чистый, релизный архив ≤ 20 МБ.

## 2. Решения по 12 приёмам

| № | Приём | Решение | Как реализовано |
| --- | --- | --- | --- |
| 1 | Детализированные модели персонажей и домов | Частично | Процедурная детализация в тех же 6 частях персонажа и батчах домов: сумка/ремень/манжеты/обувь/уши, ставни/подоконники/наличники/фонари/водостоки/коньки; бизнесы склеиваются `batchStaticGroup` |
| 2 | Процедурный шум | Да | `noise.ts`: `hash2d`, бесшовные `valueNoise2d`, `fbm2d`; грязь дорог, шероховатость, нормали |
| 3 | Карты нормалей | Да | `normalOf` (Sobel по яркости Canvas-текстур) для штукатурки/кирпича/черепицы/досок/дверей/брусчатки/травы; `heightNormalTexture` для грязи и лужиц |
| 4 | Шероховатость и мокрые поверхности | Да, выборочно | `roughnessMap` на StandardMaterial дорог, площади, воды, лужиц; сухие участки матовые, мокрые блестят |
| 5 | Контактные тени | Да | Один `InstancedMesh` blob-пятен под игроком, NPC, жителями и животными (`contactShadows.ts`) |
| 6 | Реалистичное небо + мягкие тени деревьев | Да | Атмосферный шейдер купола (`sky.ts`); теневая ортокамера ±64 м следует за игроком с шагом 0.25 м (`lighting.ts`) |
| 7 | Зеркальные отражения и лужи | Частично | Процедурная equirect-карта окружения → PMREM (24 бакета за цикл) для воды/дорог/луж; ~30 лужиц на грунтовых дорогах одним merged-мешем; SSR/планарные зеркала не используются |
| 8 | Система частиц | Да | Три пула `Points` (`particles.ts`): пыль/брызги из-под ног, круги на лужах и озере, искры из трубы мастерской |
| 9 | Subsurface scattering для снега | Нет | Согласовано: снег только на дальних горах, отдельный SSS не нужен |
| 10 | Объёмное освещение и туман | Частично | `VolumetricLightPass`: маска солнца + радиальный blur в 1/4 разрешения + композит с 4-шаговым высотным туманом и солнечным рассеянием; без per-pixel raymarch по теневой карте |
| 11 | Размытие в движении | Нет | Исключено заказчиком; дорого и размывает toon-картинку |
| 12 | Цветокоррекция | Да | `ShaderPass` после `OutputPass` (`colorGrade.ts` + `postprocessing.ts`): tint, lift, split-toning, контраст, насыщенность, виньетка; пресеты дня/заката/ночи |

## 3. Архитектура

- `src/game/scene/noise.ts` — детерминированный шум и FBM; `hash2d` реэкспортируется из `textures.ts` для совместимости тестов.
- `src/game/scene/textures.ts` — процедурные Canvas-карты: базовые (трава, штукатурка, кирпич, черепица, доски, двери), `mudTexture/mudNormalTexture/mudRoughnessTexture`, `cobbleRoughnessTexture`, `puddleNormalTexture`, `normalOf`, `heightNormalTexture`. В Node возвращают fallback-`Texture`.
- `src/game/scene/batch.ts` — ключ бакета учитывает `normalMap`, `roughnessMap`, `normalScale`, `envMapIntensity`; UV сохраняются при любой карте; материалы-бакеты переносят карты.
- `src/game/scene/roads.ts` — 5 merged-мешей дорог/обочин с общими материалами (map + normalMap + roughnessMap), `roadTopOffsetAt`; исправлена намотка полотна (нормаль вверх).
- `src/game/scene/terrain.ts` — нормали травы и брусчатки, roughness-map брусчатки.
- `src/game/scene/village.ts`, `buildings.ts` — нормали через `normalOf`, ставни/наличники/фонари/водостоки/коньки, склейка бизнесов и стройки.
- `src/game/scene/environment.ts` — `SceneEnvironment`: эквиректангулярная панорама 128×64 → `PMREMGenerator`, обновление по 24 бакетам фазы; явный `material.envMap` для материалов с `userData.envIntensity` (обход перекрытия `envMapIntensity` в r180).
- `src/game/scene/puddles.ts` — детерминированные лужи на грунтовых дорогах, один merged-меш, нормаль вверх, анимация offset карты нормалей; `isInsidePuddle`.
- `src/game/scene/sky.ts` — атмосферный шейдер, экспорт `sunDirection`, `sunsetAmount`; `depthWrite: false` у солнца/луны.
- `src/game/scene/lighting.ts` — follow-теневая камера, `SHADOW_COVERAGE = 64`.
- `src/game/scene/contactShadows.ts` — инстансные blob-тени с учётом `groundHeightAt + roadTopOffsetAt`.
- `src/game/scene/colorGrade.ts` — чистая функция `colorGradeFor(day, sunset, night)`.
- `src/game/scene/volumetric.ts` — `VolumetricLightPass` (маска → blur → композит); `PostFX` вешает `DepthTexture` на оба таргета композера и синхронизирует размеры.
- `src/game/scene/postprocessing.ts` — `RenderPass → VolumetricLightPass → Bloom → OutputPass → ColorGradeShader`; `PostFX.setTime(t)` обновляет грейд, атмосферу и проекцию солнца; на Low `postfx = null`.
- `src/game/scene/particles.ts` — `ParticlePool`/`ParticleEffects`, `stepSurfaceAt`, `footstep`, круги/искры в `update`.
- `src/game/player/CharacterRig.ts` — детализация без роста числа мешей (6 частей).
- `src/game/Game.ts` — интеграция `SceneEnvironment`, `Puddles`, `ParticleEffects`, `ContactShadows`, `postfx.setTime(t)`, обработка `result.stepped`.

## 4. Критерии приёмки

1. `npm test` — все юнит-тесты зелёные (209, включая новые `noise`, `colorGrade`, `contactShadows`, `puddles`, `particles`, расширенные `textures`/`batch`).
2. `npx tsc --noEmit` — без ошибок.
3. `npx playwright test` — 23/23, в консоли браузера нет ошибок.
4. `npm run check:perf` — пороги соблюдены; цель по факту: ≥ 58 FPS, p95 ≤ 17–20 мс, draw calls ≤ 300, треугольники ≤ 380k (факт 0.8.0: 59,1 FPS, p95 16,8 мс, 261 draw call, 315k).
5. Скриншоты `docs/screenshots` (17) и `store/screenshots` (4) пересняты; визуально: дороги видны и фактурны, мокрые блики на площади/дорогах, лужи на грунтовках, ставни/фонари/детали персонажей, тени идут от игрока.
6. `npm run release:yandex` — 186 файлов, ≤ 20 МБ; новых внешних файлов нет.
7. Low-пресет запускается без ошибок (постобработка/тени отключены).

## 5. Вне рамок

- Motion blur, SSS снега, SSR/планарные отражения, raymarch-туман с выборками теней, замена моделей на внешние тяжёлые ассеты, погодная система (дождь/гроза) — не входят в 0.8.0.
