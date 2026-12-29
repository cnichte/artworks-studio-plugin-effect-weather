import {
  generateViewerEnvironmentContentCells,
  resolveViewerEnvironmentCellSize,
  type ViewerEnvironmentAreaBounds,
  type ViewerEnvironmentAreaSpec
} from '@carstennichte/artworks-3d-viewer-runtime/scene-effects'

const protocolVersion = 1
const pluginId = 'artworks-studio-plugin-effect-weather'
const providers = [
  {
    id: 'community-scene-rain',
    displayName: 'Community Procedural Rain',
    pluginId,
    priority: 100,
    replacesKinds: ['rain'],
    defaults: { intensity: 0.6, speed: 8, size: 0.025, windSensitivity: 0.7 },
    schema: [
      { key: 'intensity', label: 'Regenintensität', type: 'number', min: 0, max: 1, step: 0.05 },
      { key: 'speed', label: 'Fallgeschwindigkeit', type: 'number', min: 0, max: 20, step: 0.25 },
      { key: 'size', label: 'Tropfengröße', type: 'number', min: 0.01, max: 0.2, step: 0.005 },
      { key: 'windSensitivity', label: 'Windempfindlichkeit', type: 'number', min: 0, max: 1, step: 0.05 }
    ]
  },
  {
    id: 'community-scene-particles',
    displayName: 'Community Flying Particles',
    pluginId,
    priority: 100,
    replacesKinds: ['particles'],
    defaults: { intensity: 0.5, speed: 1.2, size: 0.06, windSensitivity: 0.45 },
    schema: [
      { key: 'intensity', label: 'Dichte', type: 'number', min: 0, max: 1, step: 0.05 },
      { key: 'speed', label: 'Geschwindigkeit', type: 'number', min: 0, max: 5, step: 0.1 },
      { key: 'size', label: 'Partikelgröße', type: 'number', min: 0.01, max: 0.5, step: 0.01 },
      { key: 'windSensitivity', label: 'Windempfindlichkeit', type: 'number', min: 0, max: 1, step: 0.05 }
    ]
  }
]

interface Bounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  width: number
  depth: number
  centerX: number
  centerZ: number
  boundary: ViewerEnvironmentAreaBounds['boundary']
}

interface Context {
  bounds: Bounds
  qualityLevel: 'low' | 'medium' | 'high'
  environmentSegment?: {
    segmentId: string
    segment: Bounds & { frame: { matrix: number[]; up: [number, number, number] } }
  }
}

interface Instance {
  instanceId: string
  seed?: number
  area?: ViewerEnvironmentAreaSpec
}

interface SandboxInput {
  protocolVersion: number
  operation: string
  pluginId: string
  providerId?: string
  context?: Context
  config?: Record<string, string | number | boolean>
  instance?: Instance
}

function getSegment(context: Context): Bounds & { frame: { matrix: number[]; up: [number, number, number] } } {
  return context.environmentSegment?.segment ?? {
    ...context.bounds,
    frame: { matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], up: [0, 1, 0] },
    boundary: { kind: 'rectangle' }
  }
}

function positionToWorld(frame: { matrix: number[] }, x: number, y: number, z: number): [number, number, number] {
  const matrix = frame.matrix
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]
  ]
}

function createParticles(
  context: Context,
  config: Record<string, string | number | boolean>,
  instance: Instance,
  kind: 'rain' | 'particles'
) {
  const segment = getSegment(context)
  const seed = instance.seed ?? 1
  const intensity = typeof config.intensity === 'number' ? Math.max(0, Math.min(1, config.intensity)) : 0.6
  const speed = typeof config.speed === 'number' ? Math.max(0, config.speed) : (kind === 'rain' ? 8 : 1.2)
  const size = typeof config.size === 'number' ? Math.max(0.01, config.size) : (kind === 'rain' ? 0.025 : 0.06)
  const area = instance.area ?? { mode: 'all', weight: 1, includes: [], excludes: [] }
  const qualityRatio = context.qualityLevel === 'high' ? 1 : context.qualityLevel === 'medium' ? 0.45 : 0.17
  const countLimit = context.qualityLevel === 'high' ? 2200 : context.qualityLevel === 'medium' ? 1100 : 420
  const cells = generateViewerEnvironmentContentCells(
    segment,
    area,
    { seed, instanceId: instance.instanceId, segmentId: context.environmentSegment?.segmentId ?? 'flat-segment' },
    resolveViewerEnvironmentCellSize(segment, kind === 'rain' ? 1.8 : 2.4, 2200),
    qualityRatio
  ).slice(0, countLimit)
  const particles = cells.flatMap((cell, index) => {
    const sample = ((seed ^ Math.imul(index + 1, 0x45d9f3b)) >>> 0) / 0xffffffff
    if (sample > intensity) return []
    const position = positionToWorld(segment.frame, cell.x, 6 + (index % 18) * 0.7, cell.z)
    return [{
      key: `${instance.instanceId}-${kind}-${index}`,
      position,
      velocity: kind === 'rain'
        ? [0.12, -speed, 0]
        : [0.25 + sample * 0.6, 0.08 + sample * 0.2, (sample - 0.5) * 0.4],
      size,
      color: kind === 'rain' ? '#90b7c6' : '#d6c28b',
      opacity: kind === 'rain' ? 0.62 : 0.78
    }]
  })
  const windSensitivity = typeof config.windSensitivity === 'number' ? config.windSensitivity : (kind === 'rain' ? 0.7 : 0.45)
  return kind === 'rain'
    ? { kind, particles, intensity, volume: { width: segment.width, height: 18, depth: segment.depth }, windSensitivity }
    : { kind, particles, volume: { width: segment.width, height: 12, depth: segment.depth }, speed, windSensitivity }
}

export default {
  evaluate(input: SandboxInput) {
    if (input.protocolVersion !== protocolVersion) {
      throw new TypeError('Invalid weather sandbox request')
    }
    if (input.operation === 'describe-scene-effects') {
      if (input.pluginId !== pluginId) throw new TypeError('Invalid weather sandbox plugin id')
      return { protocolVersion, providers }
    }
    const provider = providers.find(candidate => candidate.id === input.providerId)
    if (input.operation !== 'scene-effects' || !provider || !input.context || !input.config || !input.instance) {
      throw new TypeError('Unsupported weather sandbox operation')
    }
    const kind = input.providerId === 'community-scene-rain' ? 'rain' : 'particles'
    return { protocolVersion, effects: [createParticles(input.context, input.config, input.instance, kind)] }
  }
}
