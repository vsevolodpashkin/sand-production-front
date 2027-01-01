# Недостающие REST-методы и поля backend

Документ фиксирует, чего не хватает в текущей спецификации
(`sand-production-v2/docs/openapi.yaml`, версия `0.1.0-SNAPSHOT`) для работы
фронтенда `sand-production-front`. Реализация — в отдельном запросе.

Приоритеты:

| Приоритет | Значение |
|---|---|
| **P0** | Без этого интерфейс не работает с реальным backend |
| **P1** | Интерфейс работает с обходными решениями, но с потерей данных или удобства |
| **P2** | Улучшения, без которых можно жить |

---

## 1. Авторизация — реализовано

Авторизация переведена на backend (этапы 1–2 плана аутентификации):

- `POST /api/v1/auth/applications` — заявка на доступ: email, текст в свободной форме, согласие → `202`;
- `POST /api/v1/auth/activate` — установка пароля по приглашению, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`,
  `POST /api/v1/auth/logout`, `POST /api/v1/auth/logout-all`, `GET /api/v1/auth/me`;
- `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`, `POST /api/v1/auth/change-password`;
- `GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/{id}`, `DELETE /api/v1/auth/me`;
- `GET /api/v1/admin/users`, `POST /api/v1/admin/users`, `PATCH /api/v1/admin/users/{id}`,
  `POST /api/v1/admin/users/{id}/invite`, `GET /api/v1/admin/applications`,
  `POST /api/v1/admin/applications/{id}/reject`, `DELETE /api/v1/admin/applications/{id}`,
  `GET /api/v1/admin/audit` (роль `ADMIN`).

Токены передаются в HttpOnly-cookie (`sp_access`, `sp_refresh`), в теле ответов их нет.
Все изменяющие запросы защищены CSRF-токеном: cookie `XSRF-TOKEN` + заголовок `X-XSRF-TOKEN`.
Проекты, наборы и расчёты принадлежат пользователю (`ownerId`); администратор видит все
проекты и расчёты, но не изменяет чужие.

---

## 2. Связь наборов и расчётов со скважиной (P0)

В интерфейсе **проект = скважина** (`/api/v1/wells`). Но ни наборы начальных
данных, ни расчёты не содержат ссылки на скважину, поэтому проекты невозможно
наполнить данными, а `GET /api/v1/filtration/params` и
`GET /api/v1/filtration/calculate` возвращают «всё сразу».

| Что нужно | Где | Предлагаемое изменение |
|---|---|---|
| Поле `wellId` | `FiltrationParamsRequest` / `FiltrationParamsResponse` | `wellId: integer`, обязательное при создании |
| Поле `wellId` | `FiltrationCalculationResponse` | заполняется из набора параметров |
| Поле `wellId` | `IntegratedRunResponse` | заполняется из набора фильтрации |
| Фильтр списков | `GET /api/v1/filtration/params?wellId=` | серверная фильтрация по скважине |
| Фильтр списков | `GET /api/v1/filtration/calculate?wellId=` | то же |
| Фильтр списков | `GET /api/v1/integrated/calculate?wellId=` | то же |

**Как сейчас:** моки возвращают `wellId`; для реального backend привязка
сущностей, созданных через интерфейс, хранится в `localStorage`
(`src/stores/links.ts`). Существующие на backend данные без `wellId` в проектах
не отображаются — на странице проектов показывается предупреждение.

**Сделано для геомеханики:** привязка `/failure/*` реализована на backend —
`wellId` в `FailureParamsRequest`/`FailureParamsResponse` и
`FailureCalculationResponse`, фильтр `?wellId=` в обоих списках. Раздел
«Геомеханика» работает с серверной привязкой; локальная привязка остаётся
только запасным вариантом. Для фильтрации и интегрированных расчётов пункт
по-прежнему актуален.

---

## 3. Проект (скважина): описание, тип, изменение (P1)

`WellResponse` содержит только `id`, `name`, `field`, `status`, `createdAt`.
В интерфейсе проекту нужны описание, тип и дата изменения.

| Что нужно | Предлагаемое изменение |
|---|---|
| Описание проекта | `WellResponse.description: string \| null`, поле в `CreateWellRequest` |
| Тип проекта | `WellResponse.kind: "filtration" \| "series"` (обычный расчёт фильтрации или серия интегрированных расчётов) |
| Дата изменения | `WellResponse.updatedAt: date-time` — сейчас сортировка «сначала недавние» опирается на `createdAt` |
| Редактирование | `PATCH /api/v1/wells/{id}` — `name`, `field`, `description`, `status` |
| Поиск и сортировка | `GET /api/v1/wells?name=&sort=createdAt|name` — сейчас есть только фильтр по имени |

**Как сейчас:** моки возвращают `description`, `kind`, `updatedAt`; без них
используются значения по умолчанию (описание — «Скважина · <месторождение>»,
тип — `filtration`). Редактирования проекта в интерфейсе нет.

---

## 4. Наборы начальных данных (P1)

| Метод / поле | Назначение | Приоритет |
|---|---|---|
| `PUT /api/v1/filtration/params/{id}` | Изменение набора (сейчас набор неизменяем) | P1 |
| `DELETE /api/v1/filtration/params/{id}` | Удаление набора | P1 |
| `d50Micrometers` в `FiltrationParamsResponse` | Медианный диаметр гравия для серий | P1 |
| Копирование набора | `POST /api/v1/filtration/params/{id}/clone` — «сделать копию и подправить» | P2 |
| То же для `/failure/params` и `/wellbore-filling/params` | Единообразие | P2 |

**Как сейчас:** `d50` вычисляется на клиенте как взвешенная медиана диаметров
типов частиц (`d50Of` в `src/domain/models.ts`) — для эталонного набора и серии
d50 совпадает с исходным значением.

---

## 5. Расчёты: жизненный цикл и прогресс (P1)

| Метод / поле | Назначение | Приоритет |
|---|---|---|
| `progress` (`0…1`) или `stepsCompleted` + `stepsTotal` в `FiltrationCalculationResponse` | Индикатор выполнения на странице расчёта | P1 |
| `DELETE /api/v1/filtration/calculate/{id}` | Отмена расчёта в очереди | P1 |
| `POST /api/v1/filtration/calculate/{id}/retry` | Повтор после ошибки | P1 |
| `wallClockSeconds` (или `durationSeconds`) | Длительность расчёта: сейчас клиент вычитает `startedAt` из `finishedAt` | P2 |
| `GET /api/v1/filtration/calculate/{id}/snapshots?from=&to=&limit=&offset=` | Выборка срезов: у длительных расчётов их сотни | P2 |
| То же для `/integrated/calculate` | Единообразие | P2 |

**Как сейчас:** прогресс есть только у моков; длительность вычисляется из
меток времени; все срезы загружаются одним запросом.

---

## 6. Поля результатов, которых нет в DTO (P1)

| Поле | Где ожидается | Зачем |
|---|---|---|
| `cakeThickness` (толщина корки, м) | `FiltrationCalculationResponse` | Показатель «Толщина корки» в результатах расчёта |
| `faceFlowFactor` (фактор потока `v_c/v₀`) | `FiltrationCalculationResponse` | Показатель «Фактор потока» |
| `faceConcentration` | `FiltrationSnapshotResponse` | Концентрация на лице фильтра; сейчас берётся `concentrationSum[0]` |
| `d50Micrometers` | `FiltrationParamsResponse` | Подписи серий и карточек проектов |
| `method` | `IntegratedRunResponse` | Постановка фильтрации в интегрированном расчёте (в ответе её нет) |
| `wellboreHeightMeters` | `IntegratedRunResponse` | Доля пересыпанного забоя: сейчас клиент догружает `/wellbore-filling/params/{id}` |
| `filledPercent` | `IntegratedRunResponse` | Готовая доля пересыпанного забоя, % (сейчас считается на клиенте) |

**Как сейчас:** все перечисленные поля возвращают моки; клиент обрабатывает их
как необязательные. Показатели «Толщина корки» и «Фактор потока» с реальным
backend будут пустыми.

---

## 7. Списки: пагинация, сортировка, фильтрация (P1)

В спецификации: «Пагинации, сортировки и фильтрации (кроме `GET /api/v1/wells?name=`) нет».
Списки расчётов и наборов со временем растут, а интерфейс показывает их все.

Предлагается единый контракт для `GET`-списков:

```
GET /api/v1/filtration/calculate?wellId=1&status=COMPLETED&page=0&size=20&sort=createdAt,desc
```

Ответ — массив (как сейчас) или конверт `{ "items": [...], "total": 42, "page": 0, "size": 20 }`.
Фильтры: `wellId`, `status`, `method`, `createdFrom`, `createdTo`, `name`.

**Как сейчас:** фильтрация по статусу, поиск и сортировка выполняются на клиенте.

---

## 8. Выгрузка и сравнение (P2)

| Метод | Назначение |
|---|---|
| `GET /api/v1/filtration/calculate/{id}/export?format=csv` | Выгрузка срезов в CSV на сервере |
| `GET /api/v1/integrated/calculate/{id}/export?format=csv` | Выгрузка итогов интегрированного расчёта |
| `GET /api/v1/filtration/calculate/compare?ids=1,2,3&metric=sigmaSum` | Сравнение расчётов по показателю |

**Как сейчас:** CSV формируется в браузере (`src/domain/export.ts`), сравнение —
по загруженным срезам.

---

## 9. Обработка ошибок (P1)

Сейчас `GlobalExceptionHandler` возвращает `500` на всё, кроме нарушения
bean-валидации (`400`) и `NotFoundException` (`404`), а тело `500` — фиксированное
`"Unexpected error occurred"`. Для интерфейса нужны:

- `401`/`403` — авторизация (см. раздел 1);
- `409` — конфликт (занятый логин, удаление используемой сущности);
- `422` — семантическая ошибка параметров расчёта;
- `400` на некорректный JSON и неверный тип path-параметра (сейчас `500`);
- понятные сообщения в `message` для показа пользователю.

---

## 10. Что уже есть и используется

Эти методы спецификации задействованы фронтендом как есть:

- `GET /api/v1/wells`, `POST /api/v1/wells`, `GET /api/v1/wells/{id}`;
- `GET /api/v1/filtration/params`, `POST /api/v1/filtration/params`, `GET /api/v1/filtration/params/{id}`;
- `GET /api/v1/filtration/calculate`, `POST /api/v1/filtration/calculate`,
  `GET /api/v1/filtration/calculate/{id}`, `GET /api/v1/filtration/calculate/{id}/snapshots`;
- `GET /api/v1/integrated/calculate`, `GET /api/v1/integrated/calculate/{id}`,
  `GET /api/v1/integrated/calculate/{id}/snapshots`;
- `GET /api/v1/wellbore-filling/params/{id}` — высота забоя для интегрированных расчётов.

Раздел «Геомеханика» (реализован в этой версии):

- `GET /api/v1/failure/params`, `POST /api/v1/failure/params`, `GET /api/v1/failure/params/{id}`;
- `GET /api/v1/failure/calculate`, `POST /api/v1/failure/calculate`,
  `GET /api/v1/failure/calculate/{id}`, `GET /api/v1/failure/calculate/{id}/snapshots`.

Не используются: `DELETE /api/v1/wells/{id}`, `POST /api/v1/integrated/calculate`, `/actuator/*`.
