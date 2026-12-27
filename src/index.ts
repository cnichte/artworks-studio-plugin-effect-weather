import {
  generateViewerEnvironmentContentCells,
  ViewerWorldSegmentFrame,
  type ViewerEnvironmentAreaSpec,
  type ViewerEnvironmentSegment
} from '@carstennichte/artworks-3d-viewer-runtime/scene-effects'
import { Vector3 } from 'three'

interface Bounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  width: number
  depth: number
  centerX: number
  centerZ: number
}

interface Context {
  bounds: Bounds
  qualityLevel: 'low' | 'medium' | 'high'
  environmentSegment?: { segmentId: string; segment: ViewerEnvironmentSegment }
}

interface Instance {
  instanceId: string
  seed?: number
  area?: ViewerEnvironmentAreaSpec
  config?: Record<string, string | number | boolean>
}

interface Particle {
  key: string
  position: [number, number, number]
  velocity: [number, number, number]
  size: number
  color: string
  opacity: number
}

function createParticles(context: Context, config: Record<string, string | number | boolean>, instance: Instance, kind: 'rain' | 'particles') {
  const segment = context.environmentSegment?.segment ?? {
    ...context.bounds,
    frame: new ViewerWorldSegmentFrame(),
    boundary: { kind: 'rectangle' as const }
  }
  const seed = instance.seed ?? 1
  const intensity = typeof config.intensity === 'number' ? Math.max(0, Math.min(1, config.intensity)) : 0.6
  const speed = typeof config.speed === 'number' ? Math.max(0, config.speed) : (kind === 'rain' ? 8 : 1.2)
  const size = typeof config.size === 'number' ? Math.max(0.01, config.size) : (kind === 'rain' ? 0.025 : 0.06)
  const area = instance.area ?? { mode: 'all' as const, weight: 1, includes: [], excludes: [] }
  const qualityRatio = context.qualityLevel === 'high' ? 1 : context.qualityLevel === 'medium' ? 0.65 : 0.35
  const countLimit = context.qualityLevel === 'high' ? 2200 : context.qualityLevel === 'medium' ? 1100 : 420
  const cells = generateViewerEnvironmentContentCells(segment, area, {
    seed,
    instanceId: instance.instanceId,
    segmentId: context.environmentSegment?.segmentId ?? 'flat-segment'
  }, kind === 'rain' ? 1.8 : 2.4, qualityRatio).slice(0, countLimit)

  const particles: Particle[] = cells.flatMap((cell, index) => {
    const sample = ((seed ^ Math.imul(index + 1, 0x45d9f3b)) >>> 0) / 0xffffffff
    if (sample > intensity) return []
    const worldPosition = segment.frame.positionToWorld(new Vector3(cell.x, 6 + (index % 18) * 0.7, cell.z))
    return [{
      key: `${instance.instanceId}-${kind}-${index}`,
      position: [worldPosition.x, worldPosition.y, worldPosition.z],
      velocity: kind === 'rain'
        ? [0.12, -speed, 0]
        : [0.25 + sample * 0.6, 0.08 + sample * 0.2, (sample - 0.5) * 0.4],
      size,
      color: kind === 'rain' ? '#90b7c6' : '#d6c28b',
      opacity: kind === 'rain' ? 0.62 : 0.78
    }]
  })
  return kind === 'rain'
    ? { kind: 'rain' as const, particles, intensity, volume: { width: segment.width, height: 18, depth: segment.depth }, windSensitivity: typeof config.windSensitivity === 'number' ? config.windSensitivity : 0.7 }
    : { kind: 'particles' as const, particles, volume: { width: segment.width, height: 12, depth: segment.depth }, speed, windSensitivity: typeof config.windSensitivity === 'number' ? config.windSensitivity : 0.45 }
}

export default {
  createSceneEffects() {
    return [
      {
        id: 'community-scene-rain',
        displayName: 'Community Procedural Rain',
        pluginId: 'artworks-studio-plugin-effect-weather',
        priority: 100,
        replacesKinds: ['rain'],
        defaults: { intensity: 0.6, speed: 8, size: 0.025, windSensitivity: 0.7 },
        schema: [
          { key: 'intensity', label: 'Regenintensität', type: 'number', min: 0, max: 1, step: 0.05 },
          { key: 'speed', label: 'Fallgeschwindigkeit', type: 'number', min: 0, max: 20, step: 0.25 },
          { key: 'size', label: 'Tropfengröße', type: 'number', min: 0.01, max: 0.2, step: 0.005 },
          { key: 'windSensitivity', label: 'Windempfindlichkeit', type: 'number', min: 0, max: 1, step: 0.05 }
        ],
        matches: () => true,
        createEffects: (context: Context, config: Record<string, string | number | boolean>, instance: Instance) =>
          [createParticles(context, config, instance, 'rain')]
      },
      {
        id: 'community-scene-particles',
        displayName: 'Community Flying Particles',
        pluginId: 'artworks-studio-plugin-effect-weather',
        priority: 100,
        replacesKinds: ['particles'],
        defaults: { intensity: 0.5, speed: 1.2, size: 0.06, windSensitivity: 0.45 },
        schema: [
          { key: 'intensity', label: 'Dichte', type: 'number', min: 0, max: 1, step: 0.05 },
          { key: 'speed', label: 'Geschwindigkeit', type: 'number', min: 0, max: 5, step: 0.1 },
          { key: 'size', label: 'Partikelgröße', type: 'number', min: 0.01, max: 0.5, step: 0.01 },
          { key: 'windSensitivity', label: 'Windempfindlichkeit', type: 'number', min: 0, max: 1, step: 0.05 }
        ],
        matches: () => true,
        createEffects: (context: Context, config: Record<string, string | number | boolean>, instance: Instance) =>
          [createParticles(context, config, instance, 'particles')]
      }
    ]
  }
}
