/**
 * Типы DTO из OpenAPI-спецификации sand-production (docs/openapi.yaml).
 *
 * Поля, помеченные «расширение», в текущей спецификации отсутствуют — их
 * возвращают только моки. Клиент обрабатывает их как необязательные, поэтому
 * приложение работает и с реальным backend (см. docs/missing-rest-methods.md).
 */

export interface ApiError {
  status: number
  error: string
  message: string
  timestamp: string
}

/* ---------------------------------------------------------------------- */
/* Скважины (в интерфейсе — проекты)                                       */
/* ---------------------------------------------------------------------- */

export type WellStatus = 'ACTIVE' | 'SUSPENDED' | 'ABANDONED'

/** Тип проекта: обычный расчёт фильтрации или серия интегрированных расчётов. */
export type ProjectKind = 'filtration' | 'series'

export interface Well {
  id: number
  name: string
  field: string
  status: WellStatus
  createdAt: string
  /** Владелец проекта. */
  ownerId?: number | null
  /** Расширение: описание проекта. */
  description?: string | null
  /** Расширение: тип проекта. */
  kind?: ProjectKind | null
  /** Расширение: дата последнего изменения. */
  updatedAt?: string | null
}

export interface CreateWellRequest {
  name: string
  field: string
  /** Расширение. */
  description?: string
  /** Расширение. */
  kind?: ProjectKind
}

/* ---------------------------------------------------------------------- */
/* Общие типы расчётов                                                     */
/* ---------------------------------------------------------------------- */

export type CalculationStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED'
export type DbfMethod = 'LINEAR' | 'RADIAL'

export interface ParticleType {
  diameterMicrometers: number
  initialConcentrationPercent: number
}

/* ---------------------------------------------------------------------- */
/* Фильтрация                                                              */
/* ---------------------------------------------------------------------- */

export interface FiltrationParams {
  id: number
  name: string
  initialConcentrationC0: number
  permeabilityDarcy: number
  initialPorosity: number
  viscosityCp: number
  initialVelocityMPerS: number
  closePackingConcentration: number
  rockDensityKgM3: number
  fluidDensityKgM3: number
  productionRateM3PerDay: number
  trappingLambdaPerM: number
  trappingBeta: number
  packingGamma: number
  grainDiameterMicrometers: number
  criticalConcentrationNumerator: number
  timeHorizonSeconds: number
  timeSteps: number
  filtrationSteps: number
  layerThicknessMeters: number
  outputIntervalSeconds: number
  faceRadiusMm: number
  cakeEnabled: boolean
  particleTypes: ParticleType[]
  createdAt: string
  /** Расширение: проект (скважина), которому принадлежит набор. */
  wellId?: number | null
  /** Владелец набора. */
  ownerId?: number | null
}

export type FiltrationParamsRequest = Omit<FiltrationParams, 'id' | 'createdAt' | 'wellId'> & {
  /** Расширение: привязка набора к проекту при создании. */
  wellId?: number
}

export interface FiltrationCalculation {
  id: number
  paramsId: number
  status: CalculationStatus
  method: DbfMethod
  stepsCompleted: number | null
  finalTimeSeconds: number | null
  finalMeanPoreDiameterMeters: number | null
  finalExcludedParticleTypes: number | null
  totalRetainedConcentration: number | null
  finalSigma: number[][] | null
  finalConcentration: number[][] | null
  errorMessage: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  /** Расширение: проект (скважина) расчёта. */
  wellId?: number | null
  /** Расширение: прогресс выполнения 0…1. */
  progress?: number | null
  /** Расширение: толщина фильтрационной корки, м. */
  cakeThickness?: number | null
  /** Расширение: фактор потока на лице фильтра v_c/v₀. */
  faceFlowFactor?: number | null
}

export interface FiltrationCalculateRequest {
  paramsId: number
  method?: DbfMethod
  /** Расширение: привязка расчёта к проекту. */
  wellId?: number
}

export interface FiltrationSnapshot {
  timeSeconds: number
  excludedParticleTypes: number
  meanPoreDiameterMeters: number
  concentrationSum: number[]
  sigmaSum: number[]
  porosity: number[]
}

/* ---------------------------------------------------------------------- */
/* Интегрированный расчёт                                                  */
/* ---------------------------------------------------------------------- */

export type IntegratedOutcome = 'FILLED' | 'PARTICLES_LIFTED' | 'NO_SAND_INFLOW' | 'HORIZON_EXCEEDED'

export interface IntegratedRun {
  id: number
  nwaParamsId: number
  filtrationParamsId: number
  wellboreParamsId: number
  status: CalculationStatus
  timeHorizonSeconds: number
  timeStepSeconds: number
  nwaTimeStepSeconds: number
  outputIntervalSeconds: number
  failureStartTime: number | null
  finalFailureRadius: number | null
  finalFailureSandConcentration: number | null
  finalMeanPoreDiameter: number | null
  bedFillingTime: number | null
  finalBedHeight: number | null
  totalSandMass: number | null
  outcome: IntegratedOutcome | null
  errorMessage: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  /** Расширение: проект (скважина) расчёта. */
  wellId?: number | null
  /** Расширение: постановка фильтрации. */
  method?: DbfMethod | null
}

export interface IntegratedSnapshotPayload {
  failure: { radiusMeters: number; sandConcentration: number }
  filtration: { faceConcentration: number; concentrationSum: number[]; sigmaSum: number[] }
  wellbore: { bedHeightMeters: number; accumulatedMassKg: number }
}

export interface IntegratedSnapshot {
  timeSeconds: number
  payload: IntegratedSnapshotPayload
}

/* ---------------------------------------------------------------------- */
/* Заполнение забоя и разрушение ПЗП (нужны для интегрированных расчётов)  */
/* ---------------------------------------------------------------------- */

export interface WellboreFillingParams {
  id: number
  name: string
  cylinderRadiusMm: number
  cylinderHeightMeters: number
  flowRateM3PerDay: number
  sandMassFraction: number
  particleDiameterMicrometers: number
  particleDensityKgM3: number
  fluidDensityKgM3: number
  fluidViscosityCp: number
  bedPorosity: number
  createdAt: string
}

export interface FailureParams {
  id: number
  name: string
  youngsModulusGPa: number
  poissonRatio: number
  ucsMPa: number
  frictionAngleDeg: number
  dilatancyAngleDeg: number
  initialStressMPa: number
  reservoirPressureAtm: number
  viscosityCp: number
  totalCompressibilityPerMPa: number
  wellRadiusMm: number
  drainageRadiusM: number
  fluidRateM3PerDay: number
  fluidRateDivisor: number
  permeabilityDarcy: number
  porosity: number
  createdAt: string
  /** Проект (скважина), которому принадлежит набор. */
  wellId?: number | null
  /** Владелец набора. */
  ownerId?: number | null
}

export type FailureParamsRequest = Omit<FailureParams, 'id' | 'createdAt' | 'wellId'> & {
  wellId?: number
}

export interface FailureCalculation {
  id: number
  paramsId: number
  wellId?: number | null
  status: CalculationStatus
  requestedEndTime: number
  timeStep: number
  /** Период записи срезов, с. */
  snapshotIntervalSeconds: number
  /** Время начала разрушения t_start, с. */
  startTime: number | null
  /** Итоговый радиус зоны разрушения R, м. */
  finalRadius: number | null
  /** Массовая доля песка в продукте Q_s. */
  sandConcentration: number | null
  steps: number | null
  errorMessage: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

export interface FailureCalculateRequest {
  paramsId: number
  /** Горизонт расчёта, с. */
  endTime: number
  /** Шаг интегрирования Рунге–Кутты, с. */
  timeStep?: number
  /** Период записи срезов, с. */
  snapshotIntervalSeconds?: number
}

export interface FailureSnapshot {
  timeSeconds: number
  radiusMeters: number
  sandConcentration: number
  rateMetersPerSecond: number
  porosity: number
}

/* ---------------------------------------------------------------------- */
/* Авторизация                                                            */
/* ---------------------------------------------------------------------- */

export type UserRole = 'USER' | 'ADMIN'
export type UserStatus = 'PENDING_EMAIL' | 'ACTIVE' | 'BLOCKED'

export interface AuthUser {
  login: string
  email: string
  role: UserRole
  emailVerified: boolean
}

export type ApplicationStatus = 'NEW' | 'APPROVED' | 'REJECTED'

export interface ApplicationRequest {
  email: string
  /** Текст в свободной форме: кто вы и зачем нужен доступ. */
  message: string
  /** Согласие на обработку персональных данных — обязательно. */
  consentAccepted: boolean
  policyVersion?: string
  /** Honeypot: поле скрыто от пользователя и заполняется только ботами. */
  website?: string
}

export interface RegistrationApplication {
  id: number
  email: string
  /** Текст заявки; null после обработки. */
  message: string | null
  status: ApplicationStatus
  createdAt: string
  processedAt: string | null
  processedByUserId: number | null
  createdUserId: number | null
}

export interface CreateUserRequest {
  login: string
  email: string
  role?: UserRole
  /** Заявка, по которой создаётся учётная запись. */
  applicationId?: number
}

export interface MessageResponse {
  message: string
}

export interface AuthSessionInfo {
  id: number
  createdAt: string
  lastUsedAt: string
  expiresAt: string
  current: boolean
  ip: string | null
  userAgent: string | null
}

export interface AdminUser {
  id: number
  login: string
  email: string
  role: UserRole
  status: UserStatus
  emailVerified: boolean
  createdAt: string
}

export interface UpdateUserRequest {
  role?: UserRole
  status?: UserStatus
}

export type AuditAction =
  | 'APPLICATION_SUBMITTED'
  | 'APPLICATION_APPROVED'
  | 'APPLICATION_REJECTED'
  | 'APPLICATION_DELETED'
  | 'USER_CREATED_BY_ADMIN'
  | 'USER_INVITED'
  | 'ACCOUNT_ACTIVATED'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET'
  | 'SESSION_REVOKED'
  | 'ACCOUNT_DELETED'
  | 'ADMIN_BOOTSTRAPPED'
  | 'DATA_ASSIGNED'
  | 'USER_ROLE_CHANGED'
  | 'USER_BLOCKED'
  | 'USER_UNBLOCKED'

export interface AuditEvent {
  id: number
  userId: number | null
  action: AuditAction
  target: string | null
  ip: string | null
  createdAt: string
}
