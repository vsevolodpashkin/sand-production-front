/**
 * Обработчики мок-сервера (MSW). Повторяют контракт OpenAPI-спецификации:
 * пути, DTO, порядок списков, коды ответов и тело ошибки `ApiError`.
 *
 * Дополнительно реализованы эндпоинты, которых пока нет на backend:
 * авторизация, привязка наборов и расчётов к скважине (`wellId`),
 * описание и тип проекта, прогресс расчёта. Полный список — в
 * docs/missing-rest-methods.md.
 */

import { http, HttpResponse } from 'msw'

import { byCreatedDesc, db, nextId, resetDb } from '@/mocks/db'
import type {
  AdminUser,
  ApiError,
  AuthUser,
  DbfMethod,
  FailureCalculateRequest,
  FailureCalculation,
  FailureParams,
  FailureParamsRequest,
  FailureSnapshot,
  FiltrationCalculateRequest,
  FiltrationCalculation,
  FiltrationParams,
  FiltrationParamsRequest,
  IntegratedRun,
  RegistrationApplication,
  UserRole,
  Well
} from '@/api/types'

const API = '/api/v1'
const LOGIN_RE = /^[A-Za-z0-9._-]{3,32}$/

/** Время в очереди и длительность «выполнения» нового расчёта, мс. */
const PENDING_MS = 1500
const RUNNING_MS = 6500

/** Расчёты, созданные через мок: только они имитируют выполнение. */
const simulated = new Set<number>()
const simulatedFailure = new Set<number>()

function apiError(status: number, error: string, message: string): Response {
  const body: ApiError = { status, error, message, timestamp: new Date().toISOString() }
  return HttpResponse.json(body, { status })
}

const notFound = (message: string) => apiError(404, 'Not Found', message)
const badRequest = (message: string) => apiError(400, 'Bad Request', message)

async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T
  } catch {
    return {} as T
  }
}

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === ''
}

function isPositive(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/* ---------------------------------------------------------------------- */
/* Авторизация                                                             */
/* ---------------------------------------------------------------------- */

const MOCK_SESSION_KEY = 'sp.mock.session'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const APPLICATION_MESSAGE = 'Заявка принята. Администратор рассмотрит её и свяжется с вами по электронной почте.'
const FORGOT_MESSAGE = 'Если указанный адрес зарегистрирован, на него отправлено письмо со ссылкой для смены пароля'

/**
 * Сессия моков хранится в localStorage: в браузере cookie HttpOnly выставить нельзя,
 * а токены в JavaScript в реальном приложении не хранятся.
 */
function currentMockLogin(): string | null {
  try {
    return localStorage.getItem(MOCK_SESSION_KEY)
  } catch {
    return null
  }
}

function mockUserResponse(login: string): AuthUser {
  const user = db.users.find((u) => u.login === login)
  return { login, email: user?.email ?? `${login}@example.com`, role: user?.role ?? 'USER', emailVerified: true }
}

function mockAdminUsers(): AdminUser[] {
  return db.users.map((user, index) => ({
    id: index + 1,
    login: user.login,
    email: user.email,
    role: user.role,
    status: user.status ?? 'ACTIVE',
    emailVerified: user.status !== 'PENDING_EMAIL',
    createdAt: new Date().toISOString()
  }))
}

/** Заявки на доступ, созданные через мок. */
const mockApplications: RegistrationApplication[] = []

const authHandlers = [
  http.get(`${API}/auth/me`, () => {
    const login = currentMockLogin()
    if (!login) return apiError(401, 'Unauthorized', 'Требуется авторизация')
    return HttpResponse.json(mockUserResponse(login))
  }),

  http.post(`${API}/auth/login`, async ({ request }) => {
    const body = await readJson<{ login?: string; password?: string }>(request)
    const login = (body.login ?? '').trim().toLowerCase()
    const password = body.password ?? ''
    if (!login || !password) return badRequest('Введите логин и пароль')

    const user = db.users.find((u) => u.login === login)
    if (!user || user.password !== password) {
      return apiError(401, 'Unauthorized', 'Неверный логин или пароль')
    }
    localStorage.setItem(MOCK_SESSION_KEY, login)
    return HttpResponse.json(mockUserResponse(login))
  }),

  http.post(`${API}/auth/applications`, async ({ request }) => {
    const body = await readJson<{
      email?: string
      message?: string
      consentAccepted?: boolean
      website?: string
    }>(request)
    const email = (body.email ?? '').trim().toLowerCase()
    const message = (body.message ?? '').trim()

    const messages: string[] = []
    if (!EMAIL_RE.test(email)) messages.push('email must be a valid email address')
    if (message.length < 10 || message.length > 2000) messages.push('message must be 10–2000 characters')
    if (!body.consentAccepted) {
      messages.push('Для отправки заявки необходимо согласие на обработку персональных данных')
    }
    if (messages.length) return badRequest(messages.join('; '))

    // Ответ всегда одинаковый; honeypot и повторные заявки не сохраняются.
    const duplicate = mockApplications.some((item) => item.email === email && item.status === 'NEW')
    if (!body.website && !duplicate) {
      mockApplications.push({
        id: nextId(mockApplications),
        email,
        message,
        status: 'NEW',
        createdAt: new Date().toISOString(),
        processedAt: null,
        processedByUserId: null,
        createdUserId: null
      })
    }
    return HttpResponse.json({ message: APPLICATION_MESSAGE }, { status: 202 })
  }),

  http.post(`${API}/auth/activate`, () => new Response(null, { status: 204 })),

  http.post(`${API}/auth/refresh`, () => {
    const login = currentMockLogin()
    if (!login) return apiError(401, 'Unauthorized', 'Сессия недействительна')
    return HttpResponse.json(mockUserResponse(login))
  }),

  http.post(`${API}/auth/logout`, () => {
    localStorage.removeItem(MOCK_SESSION_KEY)
    return new Response(null, { status: 204 })
  }),

  http.post(`${API}/auth/logout-all`, () => {
    localStorage.removeItem(MOCK_SESSION_KEY)
    return new Response(null, { status: 204 })
  }),

  http.post(`${API}/auth/forgot-password`, () => HttpResponse.json({ message: FORGOT_MESSAGE }, { status: 202 })),

  http.post(`${API}/auth/reset-password`, () => new Response(null, { status: 204 })),

  http.post(`${API}/auth/change-password`, () => new Response(null, { status: 204 })),

  http.get(`${API}/auth/sessions`, () => HttpResponse.json([])),

  http.delete(`${API}/auth/sessions/:id`, () => new Response(null, { status: 204 })),

  http.delete(`${API}/auth/me`, () => {
    localStorage.removeItem(MOCK_SESSION_KEY)
    return new Response(null, { status: 204 })
  }),

  http.get(`${API}/admin/users`, () => HttpResponse.json(mockAdminUsers())),

  http.post(`${API}/admin/users`, async ({ request }) => {
    const body = await readJson<{ login?: string; email?: string; role?: UserRole; applicationId?: number }>(request)
    const login = (body.login ?? '').trim().toLowerCase()
    const email = (body.email ?? '').trim().toLowerCase()
    if (!LOGIN_RE.test(login)) return badRequest('login: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание')
    if (!EMAIL_RE.test(email)) return badRequest('email must be a valid email address')
    if (db.users.some((user) => user.login === login)) return apiError(409, 'Conflict', 'Логин уже занят')
    if (db.users.some((user) => user.email === email)) {
      return apiError(409, 'Conflict', 'Адрес электронной почты уже используется')
    }

    const application = mockApplications.find((item) => item.id === body.applicationId)
    if (application) {
      if (application.status !== 'NEW') return apiError(409, 'Conflict', 'Заявка уже обработана')
      if (application.email !== email) {
        return badRequest('Email учётной записи должен совпадать с email заявки')
      }
    }

    db.users.push({ login, password: '', email, role: body.role ?? 'USER', status: 'PENDING_EMAIL' })
    const created = mockAdminUsers().find((user) => user.login === login)
    if (application) {
      application.status = 'APPROVED'
      application.message = null
      application.processedAt = new Date().toISOString()
      application.createdUserId = created?.id ?? null
    }
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch(`${API}/admin/users/:id`, async ({ params, request }) => {
    const id = Number(params.id)
    const body = await readJson<{ role?: UserRole; status?: string }>(request)
    const user = db.users[id - 1]
    if (!user) return notFound(`Пользователь ${params.id} не найден`)
    if (body.role) user.role = body.role
    if (body.status === 'ACTIVE') user.status = 'ACTIVE'
    return HttpResponse.json(mockAdminUsers()[id - 1])
  }),

  http.post(`${API}/admin/users/:id/invite`, () => new Response(null, { status: 204 })),

  http.get(`${API}/admin/applications`, () => HttpResponse.json(mockApplications)),

  http.post(`${API}/admin/applications/:id/reject`, ({ params }) => {
    const application = mockApplications.find((item) => item.id === Number(params.id))
    if (!application) return notFound(`Заявка ${params.id} не найдена`)
    if (application.status !== 'NEW') return apiError(409, 'Conflict', 'Заявка уже обработана')
    application.status = 'REJECTED'
    application.message = null
    application.processedAt = new Date().toISOString()
    return HttpResponse.json(application)
  }),

  http.delete(`${API}/admin/applications/:id`, ({ params }) => {
    const index = mockApplications.findIndex((item) => item.id === Number(params.id))
    if (index < 0) return notFound(`Заявка ${params.id} не найдена`)
    mockApplications.splice(index, 1)
    return new Response(null, { status: 204 })
  }),

  http.get(`${API}/admin/audit`, () => HttpResponse.json([]))
]
/* ---------------------------------------------------------------------- */
/* Скважины                                                                */
/* ---------------------------------------------------------------------- */

const wellHandlers = [
  http.get(`${API}/wells`, () => HttpResponse.json(db.wells)),

  http.post(`${API}/wells`, async ({ request }) => {
    const body = await readJson<{ name?: string; field?: string; description?: string; kind?: string }>(request)
    const messages: string[] = []
    if (isBlank(body.name)) messages.push('name: must not be blank')
    if (isBlank(body.field)) messages.push('field: must not be blank')
    if (messages.length) return badRequest(messages.join('; '))

    const now = new Date().toISOString()
    const well: Well = {
      id: nextId(db.wells),
      name: (body.name as string).trim(),
      field: (body.field as string).trim(),
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      description: body.description?.trim() || null,
      kind: body.kind === 'series' ? 'series' : 'filtration'
    }
    db.wells.push(well)
    return HttpResponse.json(well, {
      status: 201,
      headers: { Location: `${API}/wells/${well.id}` }
    })
  }),

  http.get(`${API}/wells/:id`, ({ params }) => {
    const well = db.wells.find((w) => w.id === Number(params.id))
    if (!well) return notFound(`Скважина ${params.id} не найдена`)
    return HttpResponse.json(well)
  }),

  http.delete(`${API}/wells/:id`, ({ params }) => {
    const index = db.wells.findIndex((w) => w.id === Number(params.id))
    if (index < 0) return notFound(`Скважина ${params.id} не найдена`)
    db.wells.splice(index, 1)
    return new Response(null, { status: 204 })
  })
]

/* ---------------------------------------------------------------------- */
/* Наборы начальных данных фильтрации                                      */
/* ---------------------------------------------------------------------- */

const REQUIRED_POSITIVE: Array<keyof FiltrationParamsRequest> = [
  'initialConcentrationC0',
  'permeabilityDarcy',
  'initialPorosity',
  'viscosityCp',
  'initialVelocityMPerS',
  'closePackingConcentration',
  'rockDensityKgM3',
  'fluidDensityKgM3',
  'productionRateM3PerDay',
  'trappingLambdaPerM',
  'trappingBeta',
  'packingGamma',
  'grainDiameterMicrometers',
  'criticalConcentrationNumerator',
  'timeHorizonSeconds',
  'timeSteps',
  'filtrationSteps',
  'layerThicknessMeters',
  'outputIntervalSeconds'
]

function validateParams(body: FiltrationParamsRequest): string[] {
  const messages: string[] = []
  if (isBlank(body.name)) messages.push('name: must not be blank')
  for (const key of REQUIRED_POSITIVE) {
    if (!isPositive(body[key])) messages.push(`${key}: must be greater than 0`)
  }
  if (body.faceRadiusMm !== undefined && !isPositive(body.faceRadiusMm)) {
    messages.push('faceRadiusMm: must be greater than 0')
  }
  if (!Array.isArray(body.particleTypes) || !body.particleTypes.length) {
    messages.push('particleTypes: must not be empty')
  } else {
    body.particleTypes.forEach((type, i) => {
      if (!isPositive(type?.diameterMicrometers)) {
        messages.push(`particleTypes[${i}].diameterMicrometers: must be greater than 0`)
      }
      if (!isPositive(type?.initialConcentrationPercent)) {
        messages.push(`particleTypes[${i}].initialConcentrationPercent: must be greater than 0`)
      }
    })
  }
  return messages
}

const filtrationParamsHandlers = [
  http.get(`${API}/filtration/params`, () => HttpResponse.json(byCreatedDesc(db.filtrationParams))),

  http.post(`${API}/filtration/params`, async ({ request }) => {
    const body = await readJson<FiltrationParamsRequest>(request)
    const messages = validateParams(body)
    if (messages.length) return badRequest(messages.join('; '))

    const params: FiltrationParams = {
      id: nextId(db.filtrationParams),
      name: body.name.trim(),
      initialConcentrationC0: body.initialConcentrationC0,
      permeabilityDarcy: body.permeabilityDarcy,
      initialPorosity: body.initialPorosity,
      viscosityCp: body.viscosityCp,
      initialVelocityMPerS: body.initialVelocityMPerS,
      closePackingConcentration: body.closePackingConcentration,
      rockDensityKgM3: body.rockDensityKgM3,
      fluidDensityKgM3: body.fluidDensityKgM3,
      productionRateM3PerDay: body.productionRateM3PerDay,
      trappingLambdaPerM: body.trappingLambdaPerM,
      trappingBeta: body.trappingBeta,
      packingGamma: body.packingGamma,
      grainDiameterMicrometers: body.grainDiameterMicrometers,
      criticalConcentrationNumerator: body.criticalConcentrationNumerator,
      timeHorizonSeconds: body.timeHorizonSeconds,
      timeSteps: body.timeSteps,
      filtrationSteps: body.filtrationSteps,
      layerThicknessMeters: body.layerThicknessMeters,
      outputIntervalSeconds: body.outputIntervalSeconds,
      faceRadiusMm: body.faceRadiusMm ?? 100,
      cakeEnabled: body.cakeEnabled ?? false,
      particleTypes: body.particleTypes,
      createdAt: new Date().toISOString(),
      wellId: body.wellId ?? null
    }
    db.filtrationParams.push(params)
    return HttpResponse.json(params, {
      status: 201,
      headers: { Location: `${API}/filtration/params/${params.id}` }
    })
  }),

  http.get(`${API}/filtration/params/:id`, ({ params }) => {
    const found = db.filtrationParams.find((p) => p.id === Number(params.id))
    if (!found) return notFound(`Набор начальных данных ${params.id} не найден`)
    return HttpResponse.json(found)
  })
]

/* ---------------------------------------------------------------------- */
/* Расчёты фильтрации                                                      */
/* ---------------------------------------------------------------------- */

/**
 * Продвигает состояние нового расчёта по времени: PENDING → RUNNING → COMPLETED.
 * Переходы вычисляются при каждом чтении, поэтому опрос статуса клиентом
 * показывает реалистичную смену состояний без таймеров.
 */
function advance(calc: FiltrationCalculation): void {
  if (!simulated.has(calc.id)) return
  if (calc.status === 'COMPLETED' || calc.status === 'FAILED') return
  const createdMs = new Date(calc.createdAt).getTime()
  const elapsed = Date.now() - createdMs
  const startedAt = new Date(createdMs + PENDING_MS).toISOString()

  if (elapsed < PENDING_MS) {
    calc.status = 'PENDING'
    calc.progress = 0
    return
  }

  calc.startedAt = calc.startedAt ?? startedAt

  if (elapsed < PENDING_MS + RUNNING_MS) {
    calc.status = 'RUNNING'
    calc.progress = Math.min(0.96, 0.05 + (0.9 * (elapsed - PENDING_MS)) / RUNNING_MS)
    return
  }

  calc.finishedAt = new Date().toISOString()
  calc.progress = 1

  const params = db.filtrationParams.find((p) => p.id === calc.paramsId)
  // Демонстрация ошибки: набор с пометкой «ошибка» в названии.
  if (params && /ошибка|fail/i.test(params.name)) {
    calc.status = 'FAILED'
    calc.errorMessage = 'Calculation diverged at step 1204: C[1][3] = NaN is not finite'
    calc.progress = 0
    return
  }

  // Результат берём из ближайшего завершённого расчёта — тех же данных хватает
  // для проверки таблиц, графиков и выгрузки.
  const template =
    db.filtrationCalculations.find(
      (c) => c.id !== calc.id && c.status === 'COMPLETED' && c.paramsId === calc.paramsId
    ) ?? db.filtrationCalculations.find((c) => c.id !== calc.id && c.status === 'COMPLETED')

  calc.status = 'COMPLETED'
  calc.stepsCompleted = params?.timeSteps ?? template?.stepsCompleted ?? null
  calc.finalTimeSeconds = params?.timeHorizonSeconds ?? template?.finalTimeSeconds ?? null
  calc.finalMeanPoreDiameterMeters = template?.finalMeanPoreDiameterMeters ?? null
  calc.finalExcludedParticleTypes = template?.finalExcludedParticleTypes ?? null
  calc.totalRetainedConcentration = template?.totalRetainedConcentration ?? null
  calc.finalSigma = template?.finalSigma ?? null
  calc.finalConcentration = template?.finalConcentration ?? null
  calc.cakeThickness = params?.cakeEnabled ? (template?.cakeThickness ?? 2.4e-5) : 0
  calc.faceFlowFactor = params?.cakeEnabled ? (template?.faceFlowFactor ?? 0.87) : 1

  const templateSnapshots = template ? db.filtrationSnapshots[String(template.id)] : undefined
  if (templateSnapshots) {
    db.filtrationSnapshots[String(calc.id)] = structuredClone(templateSnapshots)
  }
}

const filtrationCalculationHandlers = [
  http.get(`${API}/filtration/calculate`, () => {
    db.filtrationCalculations.forEach(advance)
    return HttpResponse.json(byCreatedDesc(db.filtrationCalculations))
  }),

  http.post(`${API}/filtration/calculate`, async ({ request }) => {
    const body = await readJson<FiltrationCalculateRequest>(request)
    if (!isPositive(body.paramsId)) return badRequest('paramsId: must be greater than 0')

    const method = String(body.method ?? 'LINEAR').trim().toUpperCase()
    if (method !== 'LINEAR' && method !== 'RADIAL') {
      return badRequest(`Unsupported filtration method '${body.method}'; expected one of LINEAR, RADIAL`)
    }

    const params = db.filtrationParams.find((p) => p.id === body.paramsId)
    if (!params) return notFound(`Набор начальных данных ${body.paramsId} не найден`)

    const calc: FiltrationCalculation = {
      id: nextId(db.filtrationCalculations),
      paramsId: params.id,
      status: 'PENDING',
      method: method as DbfMethod,
      stepsCompleted: null,
      finalTimeSeconds: null,
      finalMeanPoreDiameterMeters: null,
      finalExcludedParticleTypes: null,
      totalRetainedConcentration: null,
      finalSigma: null,
      finalConcentration: null,
      errorMessage: null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      finishedAt: null,
      wellId: body.wellId ?? params.wellId ?? null,
      progress: 0,
      cakeThickness: null,
      faceFlowFactor: null
    }
    db.filtrationCalculations.push(calc)
    simulated.add(calc.id)
    return HttpResponse.json(calc, {
      status: 202,
      headers: { Location: `${API}/filtration/calculate/${calc.id}` }
    })
  }),

  http.get(`${API}/filtration/calculate/:id`, ({ params }) => {
    const calc = db.filtrationCalculations.find((c) => c.id === Number(params.id))
    if (!calc) return notFound(`Расчёт фильтрации ${params.id} не найден`)
    advance(calc)
    return HttpResponse.json(calc)
  }),

  http.get(`${API}/filtration/calculate/:id/snapshots`, ({ params }) => {
    const calc = db.filtrationCalculations.find((c) => c.id === Number(params.id))
    if (!calc) return notFound(`Расчёт фильтрации ${params.id} не найден`)
    advance(calc)
    return HttpResponse.json(db.filtrationSnapshots[String(calc.id)] ?? [])
  })
]

/* ---------------------------------------------------------------------- */
/* Интегрированные расчёты                                                 */
/* ---------------------------------------------------------------------- */

const integratedHandlers = [
  http.get(`${API}/integrated/calculate`, () => HttpResponse.json(byCreatedDesc(db.integratedRuns))),

  http.post(`${API}/integrated/calculate`, async ({ request }) => {
    const body = await readJson<{
      nwaParamsId?: number
      filtrationParamsId?: number
      wellboreParamsId?: number
      timeHorizonSeconds?: number
      timeStepSeconds?: number
      nwaTimeStepSeconds?: number
      outputIntervalSeconds?: number
      wellId?: number
    }>(request)

    const messages: string[] = []
    if (!isPositive(body.nwaParamsId)) messages.push('nwaParamsId: must be greater than 0')
    if (!isPositive(body.filtrationParamsId)) messages.push('filtrationParamsId: must be greater than 0')
    if (!isPositive(body.wellboreParamsId)) messages.push('wellboreParamsId: must be greater than 0')
    if (messages.length) return badRequest(messages.join('; '))

    const nwa = db.failureParams.find((p) => p.id === body.nwaParamsId)
    const filtration = db.filtrationParams.find((p) => p.id === body.filtrationParamsId)
    const wellbore = db.wellboreParams.find((p) => p.id === body.wellboreParamsId)
    if (!nwa) return notFound(`Набор начальных данных разрушения ПЗП ${body.nwaParamsId} не найден`)
    if (!filtration) return notFound(`Набор начальных данных фильтрации ${body.filtrationParamsId} не найден`)
    if (!wellbore) return notFound(`Набор начальных данных забоя ${body.wellboreParamsId} не найден`)

    const template = db.integratedRuns.find((r) => r.status === 'COMPLETED')
    const now = new Date().toISOString()
    const run: IntegratedRun = {
      id: nextId(db.integratedRuns),
      nwaParamsId: nwa.id,
      filtrationParamsId: filtration.id,
      wellboreParamsId: wellbore.id,
      status: 'COMPLETED',
      timeHorizonSeconds: body.timeHorizonSeconds ?? 86400,
      timeStepSeconds: body.timeStepSeconds ?? 60,
      nwaTimeStepSeconds: body.nwaTimeStepSeconds ?? 0.1,
      outputIntervalSeconds: body.outputIntervalSeconds ?? 3600,
      failureStartTime: template?.failureStartTime ?? null,
      finalFailureRadius: template?.finalFailureRadius ?? null,
      finalFailureSandConcentration: template?.finalFailureSandConcentration ?? null,
      finalMeanPoreDiameter: template?.finalMeanPoreDiameter ?? null,
      bedFillingTime: template?.bedFillingTime ?? null,
      finalBedHeight: template?.finalBedHeight ?? null,
      totalSandMass: template?.totalSandMass ?? null,
      outcome: template?.outcome ?? null,
      errorMessage: null,
      createdAt: now,
      startedAt: now,
      finishedAt: new Date(Date.now() + 1200).toISOString(),
      wellId: body.wellId ?? filtration.wellId ?? null,
      method: 'LINEAR'
    }
    db.integratedRuns.push(run)
    return HttpResponse.json(run, {
      status: 202,
      headers: { Location: `${API}/integrated/calculate/${run.id}` }
    })
  }),

  http.get(`${API}/integrated/calculate/:id`, ({ params }) => {
    const run = db.integratedRuns.find((r) => r.id === Number(params.id))
    if (!run) return notFound(`Интегрированный расчёт ${params.id} не найден`)
    return HttpResponse.json(run)
  }),

  http.get(`${API}/integrated/calculate/:id/snapshots`, ({ params }) => {
    const run = db.integratedRuns.find((r) => r.id === Number(params.id))
    if (!run) return notFound(`Интегрированный расчёт ${params.id} не найден`)
    return HttpResponse.json(db.integratedSnapshots[String(run.id)] ?? [])
  })
]

/* ---------------------------------------------------------------------- */
/* Справочные наборы других разделов                                       */
/* ---------------------------------------------------------------------- */

/* ---------------------------------------------------------------------- */
/* Геомеханика: наборы и расчёты разрушения ПЗП                             */
/* ---------------------------------------------------------------------- */

const FAILURE_POSITIVE: Array<keyof FailureParamsRequest> = [
  'ucsMPa',
  'frictionAngleDeg',
  'dilatancyAngleDeg',
  'initialStressMPa',
  'viscosityCp',
  'totalCompressibilityPerMPa',
  'wellRadiusMm',
  'permeabilityDarcy',
  'porosity'
]

const FAILURE_REQUIRED: Array<keyof FailureParamsRequest> = [
  'youngsModulusGPa',
  'poissonRatio',
  'reservoirPressureAtm',
  'drainageRadiusM',
  'fluidRateM3PerDay',
  'fluidRateDivisor'
]

function validateFailureParams(body: FailureParamsRequest): string[] {
  const messages: string[] = []
  if (isBlank(body.name)) messages.push('name: must not be blank')
  for (const key of FAILURE_REQUIRED) {
    if (typeof body[key] !== 'number' || !Number.isFinite(body[key])) messages.push(`${key}: must be a number`)
  }
  for (const key of FAILURE_POSITIVE) {
    if (!isPositive(body[key])) messages.push(`${key}: must be greater than 0`)
  }
  if (typeof body.poissonRatio === 'number' && (body.poissonRatio < 0 || body.poissonRatio > 0.499)) {
    messages.push('poissonRatio: must be between 0.0 and 0.499')
  }
  return messages
}

/**
 * Условная модель роста зоны разрушения: после t_start радиус растёт как √(t − t_start),
 * приток песка и пористость — простые функции времени. Нужна только для демонстрации
 * интерфейса; реальный расчёт выполняет backend.
 */
function simulateFailure(
  params: FailureParams,
  endTime: number,
  snapshotIntervalSeconds: number
): FailureSnapshot[] {
  const rw = params.wellRadiusMm / 1000
  const tStart = endTime * 0.1
  const count = Math.max(1, Math.ceil(endTime / snapshotIntervalSeconds))
  const snapshots: FailureSnapshot[] = []
  for (let i = 0; i <= count; i++) {
    const t = Math.min(endTime, i * snapshotIntervalSeconds)
    const tau = Math.max(0, t - tStart) / endTime
    const radius = rw * (1 + 0.8 * Math.sqrt(tau))
    const rate = t > tStart ? (0.4 * rw) / (Math.sqrt(tau) * endTime) : 0
    snapshots.push({
      timeSeconds: t,
      radiusMeters: radius,
      sandConcentration: 0.002 * Math.sqrt(tau),
      rateMetersPerSecond: rate,
      porosity: params.porosity * (1 - 0.3 * tau)
    })
  }
  return snapshots
}

function advanceFailure(calc: FailureCalculation): void {
  if (!simulatedFailure.has(calc.id)) return
  if (calc.status === 'COMPLETED' || calc.status === 'FAILED') return
  const createdMs = new Date(calc.createdAt).getTime()
  const elapsed = Date.now() - createdMs

  if (elapsed < PENDING_MS) {
    calc.status = 'PENDING'
    return
  }
  calc.startedAt = calc.startedAt ?? new Date(createdMs + PENDING_MS).toISOString()
  if (elapsed < PENDING_MS + RUNNING_MS) {
    calc.status = 'RUNNING'
    return
  }

  calc.finishedAt = new Date().toISOString()
  const params = db.failureParams.find((p) => p.id === calc.paramsId)
  if (!params) {
    calc.status = 'FAILED'
    calc.errorMessage = `Набор начальных данных ${calc.paramsId} не найден`
    return
  }

  const snapshots = simulateFailure(params, calc.requestedEndTime, calc.snapshotIntervalSeconds)
  db.failureSnapshots[String(calc.id)] = snapshots
  const last = snapshots[snapshots.length - 1]
  calc.status = 'COMPLETED'
  calc.startTime = calc.requestedEndTime * 0.1
  calc.finalRadius = last.radiusMeters
  calc.sandConcentration = last.sandConcentration
  calc.steps = Math.max(1, Math.round(calc.requestedEndTime / calc.timeStep))
}

const failureHandlers = [
  http.get(`${API}/failure/params`, () => HttpResponse.json(byCreatedDesc(db.failureParams))),

  http.post(`${API}/failure/params`, async ({ request }) => {
    const body = await readJson<FailureParamsRequest>(request)
    const messages = validateFailureParams(body)
    if (messages.length) return badRequest(messages.join('; '))

    const params: FailureParams = {
      id: nextId(db.failureParams),
      name: body.name.trim(),
      youngsModulusGPa: body.youngsModulusGPa,
      poissonRatio: body.poissonRatio,
      ucsMPa: body.ucsMPa,
      frictionAngleDeg: body.frictionAngleDeg,
      dilatancyAngleDeg: body.dilatancyAngleDeg,
      initialStressMPa: body.initialStressMPa,
      reservoirPressureAtm: body.reservoirPressureAtm,
      viscosityCp: body.viscosityCp,
      totalCompressibilityPerMPa: body.totalCompressibilityPerMPa,
      wellRadiusMm: body.wellRadiusMm,
      drainageRadiusM: body.drainageRadiusM,
      fluidRateM3PerDay: body.fluidRateM3PerDay,
      fluidRateDivisor: body.fluidRateDivisor,
      permeabilityDarcy: body.permeabilityDarcy,
      porosity: body.porosity,
      createdAt: new Date().toISOString(),
      wellId: body.wellId ?? null
    }
    db.failureParams.push(params)
    return HttpResponse.json(params, {
      status: 201,
      headers: { Location: `${API}/failure/params/${params.id}` }
    })
  }),

  http.get(`${API}/failure/params/:id`, ({ params }) => {
    const found = db.failureParams.find((p) => p.id === Number(params.id))
    if (!found) return notFound(`Набор начальных данных ${params.id} не найден`)
    return HttpResponse.json(found)
  }),

  http.get(`${API}/failure/calculate`, () => {
    db.failureCalculations.forEach(advanceFailure)
    return HttpResponse.json(byCreatedDesc(db.failureCalculations))
  }),

  http.post(`${API}/failure/calculate`, async ({ request }) => {
    const body = await readJson<FailureCalculateRequest>(request)
    if (!isPositive(body.paramsId)) return badRequest('paramsId: must be greater than 0')
    if (!isPositive(body.endTime)) return badRequest('endTime: must be greater than 0')

    const params = db.failureParams.find((p) => p.id === body.paramsId)
    if (!params) return notFound(`Набор начальных данных ${body.paramsId} не найден`)

    const calc: FailureCalculation = {
      id: nextId(db.failureCalculations),
      paramsId: params.id,
      wellId: params.wellId ?? null,
      status: 'PENDING',
      requestedEndTime: body.endTime,
      timeStep: body.timeStep ?? 0.1,
      snapshotIntervalSeconds: body.snapshotIntervalSeconds ?? 10,
      startTime: null,
      finalRadius: null,
      sandConcentration: null,
      steps: null,
      errorMessage: null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      finishedAt: null
    }
    db.failureCalculations.push(calc)
    simulatedFailure.add(calc.id)
    return HttpResponse.json(calc, {
      status: 202,
      headers: { Location: `${API}/failure/calculate/${calc.id}` }
    })
  }),

  http.get(`${API}/failure/calculate/:id`, ({ params }) => {
    const calc = db.failureCalculations.find((c) => c.id === Number(params.id))
    if (!calc) return notFound(`Расчёт разрушения ПЗП ${params.id} не найден`)
    advanceFailure(calc)
    return HttpResponse.json(calc)
  }),

  http.get(`${API}/failure/calculate/:id/snapshots`, ({ params }) => {
    const calc = db.failureCalculations.find((c) => c.id === Number(params.id))
    if (!calc) return notFound(`Расчёт разрушения ПЗП ${params.id} не найден`)
    advanceFailure(calc)
    return HttpResponse.json(db.failureSnapshots[String(calc.id)] ?? [])
  })
]

const referenceHandlers = [
  http.get(`${API}/wellbore-filling/params`, () => HttpResponse.json(byCreatedDesc(db.wellboreParams))),
  http.get(`${API}/wellbore-filling/params/:id`, ({ params }) => {
    const found = db.wellboreParams.find((p) => p.id === Number(params.id))
    if (!found) return notFound(`Набор начальных данных ${params.id} не найден`)
    return HttpResponse.json(found)
  })
]

/** Сбросить состояние моков к исходным фикстурам. */
export function resetMocks(): void {
  resetDb()
  simulated.clear()
  simulatedFailure.clear()
}

export const handlers = [
  ...authHandlers,
  ...wellHandlers,
  ...filtrationParamsHandlers,
  ...filtrationCalculationHandlers,
  ...integratedHandlers,
  ...failureHandlers,
  ...referenceHandlers
]
