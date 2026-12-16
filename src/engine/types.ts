/**
 * ROUTEX — tipos do motor de otimização (Etapa 3).
 *
 * O motor é TypeScript puro: não conhece React, rede nem Supabase. Todas as
 * grandezas são inteiras para evitar erros de arredondamento:
 *   - instantes: segundos desde 1970-01-01T00:00:00Z (epoch);
 *   - durações: segundos;
 *   - distâncias: metros.
 */

export const ENGINE_VERSION = 'routex-engine/0.1.0'

/** Limite do MVP: a matriz (N+1)² precisa caber em 625 elementos numa única chamada. */
export const MAX_ORDERS_PER_ANALYSIS = 24

export interface LatLng {
  latitude: number
  longitude: number
}

/** Pedido já validado (com coordenadas) e com horários resolvidos em epoch. */
export interface EngineOrder {
  id: string
  location: LatLng
  /** Carga do pedido (peso/volume estimado), inteiro >= 1. */
  loadUnits: number
  /** Tempo de atendimento no endereço. `null` = usa o padrão das configurações. */
  serviceSeconds: number | null
  /** A partir de quando o cliente pode receber (epoch s). `null` = sem restrição. */
  recipientAvailableFrom: number | null
  /** Prazo máximo de chegada (epoch s). `null` = sem prazo. */
  deadline: number | null
}

/**
 * Regra de retorno à origem (decisão 1, regra R1).
 * MVP: só se volta à origem quando o limite de pedidos ou de carga exige outra viagem.
 * Futuro: pontos de coleta com horário de retirada entram como outra política.
 */
export type ReturnPolicy = 'only_when_capacity_requires'

export interface EngineSettings {
  /** Limite de pedidos por viagem (máximo, não obrigação de preencher). */
  maxOrdersPerTrip: number
  /** Limite de carga por viagem. `null` = sem limite de carga. */
  maxLoadUnits: number | null
  /** Tempo de atendimento padrão por parada. */
  defaultServiceSeconds: number
  /** Tempo para recarregar pedidos na origem entre viagens. */
  reloadSeconds: number
  returnPolicy: ReturnPolicy
}

export interface EngineInput {
  /** Início da análise: saída da primeira viagem (epoch s). */
  referenceTime: number
  origin: LatLng
  orders: EngineOrder[]
  settings: EngineSettings
}

/**
 * Matriz quadrada de deslocamentos entre pontos. O ponto 0 é sempre a origem;
 * os demais são os endereços distintos dos pedidos (ver matrix.ts).
 * Pode ser assimétrica (ida e volta diferentes).
 */
export interface TravelMatrix {
  size: number
  durations: number[][]
  distances: number[][]
}

/** Motivos pelos quais um pedido fica fora de todas as viagens. */
export type UnassignedReason = 'EXCEEDS_VEHICLE_CAPACITY'

/** Proposta de solução: quais pedidos em cada viagem, em ordem de parada. */
export interface Plan {
  /** Viagens na ordem em que serão feitas; cada uma lista os pedidos em ordem de parada. */
  trips: string[][]
  unassigned: { orderId: string; reason: UnassignedReason }[]
}

/** Classificação de um atraso (decisão 6). */
export type LateReason =
  /** Atrasaria mesmo entregue sozinho, direto da origem, no início da análise. */
  | 'unavoidable'
  /** Sozinho daria tempo; o atraso vem do conflito com outros pedidos dentro das viagens permitidas. */
  | 'conflict'

export interface StopSchedule {
  orderId: string
  point: number
  legDurationSeconds: number
  legDistanceMeters: number
  arrival: number
  serviceStart: number
  waitingSeconds: number
  serviceSeconds: number
  departure: number
  latenessSeconds: number
  lateReason: LateReason | null
}

export interface TripSchedule {
  stops: StopSchedule[]
  departure: number
  /** Fim da viagem: saída da última parada, ou chegada à origem quando há retorno. */
  end: number
  requiresReturn: boolean
  returnDurationSeconds: number
  returnDistanceMeters: number
  orderCount: number
  loadUnits: number
  /** Deslocamento + espera + atendimento + retorno. */
  totalDurationSeconds: number
  /** Distância das pernas + retorno. */
  totalDistanceMeters: number
}

/** Objetivo lexicográfico (regra R1): viagens → atrasados → atraso total → duração → distância. */
export interface Objective {
  trips: number
  lateCount: number
  totalLatenessSeconds: number
  totalDurationSeconds: number
  totalDistanceMeters: number
}

export interface PlanSchedule {
  trips: TripSchedule[]
  unassigned: Plan['unassigned']
  objective: Objective
  /** Fim da última viagem (epoch s). */
  end: number
}

/** Códigos de motivo usados nas explicações (textos em pt-BR vêm na fase 3.3). */
export type ReasonCode =
  | 'GROUPED_NEARBY'
  | 'SEPARATED_CAPACITY_COUNT'
  | 'SEPARATED_LOAD'
  | 'WAIT_RECIPIENT_WINDOW'
  | 'LATE_UNAVOIDABLE'
  | 'LATE_CONFLICT'
  | 'EXCEEDS_VEHICLE_CAPACITY'
