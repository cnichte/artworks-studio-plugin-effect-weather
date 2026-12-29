// apps/artworks-3d-viewer-runtime/dist/scene-effects/environment-area.js
function resolveViewerEnvironmentCellSize(bounds, requestedSize, maxCells) {
  if (!Number.isFinite(requestedSize) || requestedSize <= 0 || !Number.isSafeInteger(maxCells) || maxCells < 4 || ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(Number.isFinite) || bounds.maxX <= bounds.minX || bounds.maxZ <= bounds.minZ) {
    throw new RangeError("Invalid environment cell budget");
  }
  let size = Math.max(requestedSize, Math.sqrt((bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ) / maxCells));
  const count = () => (Math.ceil(bounds.maxX / size) - Math.floor(bounds.minX / size)) * (Math.ceil(bounds.maxZ / size) - Math.floor(bounds.minZ / size));
  while (count() > maxCells)
    size *= 1.05;
  return size;
}
function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function validateViewerEnvironmentAreaSpec(spec) {
  const errors = [];
  if (!spec || typeof spec !== "object" || Array.isArray(spec))
    return ["area spec must be an object"];
  const value = spec;
  if (value.mode !== "all" && value.mode !== "islands")
    errors.push("mode must be all or islands");
  if (!finite(value.weight) || value.weight < 0 || value.weight > 1)
    errors.push("weight must be between 0 and 1");
  if (!Array.isArray(value.includes))
    errors.push("includes must be an array");
  if (!Array.isArray(value.excludes))
    errors.push("excludes must be an array");
  for (const region of [...Array.isArray(value.includes) ? value.includes : [], ...Array.isArray(value.excludes) ? value.excludes : []]) {
    if (!region || typeof region !== "object" || Array.isArray(region)) {
      errors.push("area region must be an object");
      continue;
    }
    const area = region;
    if (area.shape !== "circle" && area.shape !== "rectangle")
      errors.push("area shape must be circle or rectangle");
    if (!finite(area.centerX) || !finite(area.centerZ))
      errors.push("area center must contain finite coordinates");
    if (area.shape === "circle" && (!finite(area.radius) || area.radius <= 0))
      errors.push("circle radius must be positive");
    if (area.shape === "rectangle" && (!finite(area.width) || area.width <= 0 || !finite(area.depth) || area.depth <= 0))
      errors.push("rectangle size must be positive");
    if (area.weight !== void 0 && (!finite(area.weight) || area.weight < 0 || area.weight > 1)) {
      errors.push("region weight must be between 0 and 1");
    }
  }
  if (value.mode === "islands" && value.islands === void 0)
    errors.push("islands settings are required");
  if (value.islands !== void 0) {
    if (!value.islands || typeof value.islands !== "object" || Array.isArray(value.islands)) {
      errors.push("islands settings are required");
    } else {
      const islands = value.islands;
      if ("seed" in islands)
        errors.push("island seed is not supported; use the instance seed");
      if (!finite(islands.count) || !Number.isSafeInteger(islands.count) || islands.count < 0 || islands.count > 1e5) {
        errors.push("island count must be an integer between 0 and 100000");
      }
      if (islands.shape !== "circle" && islands.shape !== "rectangle")
        errors.push("island shape must be circle or rectangle");
      if (!finite(islands.sizeWidth) || islands.sizeWidth <= 0)
        errors.push("island sizeWidth must be positive");
      if (!finite(islands.sizeDepth) || islands.sizeDepth <= 0)
        errors.push("island sizeDepth must be positive");
      if (islands.distribution !== "random" && islands.distribution !== "grid")
        errors.push("island distribution must be random or grid");
      if (!finite(islands.contentDensity) || islands.contentDensity < 0 || islands.contentDensity > 1)
        errors.push("contentDensity must be between 0 and 1");
    }
  }
  return errors;
}
function validateAreaInputs(bounds, spec) {
  const errors = validateViewerEnvironmentAreaSpec(spec);
  if (errors.length > 0)
    throw new RangeError(`Invalid environment area: ${errors.join("; ")}`);
  if (![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ, bounds.width, bounds.depth].every(finite) || bounds.maxX <= bounds.minX || bounds.maxZ <= bounds.minZ || bounds.width <= 0 || bounds.depth <= 0 || bounds.width !== bounds.maxX - bounds.minX || bounds.depth !== bounds.maxZ - bounds.minZ) {
    throw new RangeError("Invalid environment segment bounds");
  }
  const boundary = bounds.boundary;
  if (!boundary || boundary.kind !== "rectangle" && !(boundary.kind === "disc" && finite(boundary.radius) && boundary.radius > 0) && !(boundary.kind === "half-planes" && Array.isArray(boundary.edges) && boundary.edges.length >= 3 && boundary.edges.every((edge) => finite(edge.normalX) && finite(edge.normalZ) && finite(edge.offset) && Math.abs(Math.hypot(edge.normalX, edge.normalZ) - 1) < 1e-8)))
    throw new RangeError("Invalid environment segment boundary");
}
function validateIdentity(identity) {
  if (!identity || typeof identity !== "object")
    throw new RangeError("Environment generation identity is required");
  if (typeof identity.instanceId !== "string" || !identity.instanceId.trim())
    throw new RangeError("instanceId is required");
  if (typeof identity.segmentId !== "string" || !identity.segmentId.trim())
    throw new RangeError("segmentId is required");
  if (!Number.isSafeInteger(identity.seed))
    throw new RangeError("seed must be a safe integer");
}
function sample(identity, domain, ...address) {
  const key = JSON.stringify(["environment-v1", identity.seed, identity.instanceId, identity.segmentId, domain, ...address]);
  let value = 2166136261;
  for (let index = 0; index < key.length; index++) {
    value = Math.imul(value ^ key.charCodeAt(index), 16777619);
  }
  value = Math.imul(value ^ value >>> 16, 73244475);
  value = Math.imul(value ^ value >>> 16, 73244475);
  return ((value ^ value >>> 16) >>> 0) / 4294967296;
}
function generateRegions(bounds, spec, identity) {
  if (spec.mode !== "islands" || !spec.islands)
    return [];
  const settings = spec.islands;
  if (settings.count === 0)
    return [];
  const columns = settings.distribution === "grid" ? Math.max(1, Math.ceil(Math.sqrt(settings.count * bounds.width / bounds.depth))) : 0;
  const rows = columns > 0 ? Math.max(1, Math.ceil(settings.count / columns)) : 0;
  const regions = [];
  for (let index = 0; index < settings.count; index++) {
    let x;
    let z;
    if (settings.distribution === "grid") {
      const column = index % columns;
      const row = Math.floor(index / columns);
      x = bounds.minX + (column + 0.5) / columns * bounds.width;
      z = bounds.minZ + (row + 0.5) / rows * bounds.depth;
    } else {
      x = bounds.minX + sample(identity, "island-x", index) * bounds.width;
      z = bounds.minZ + sample(identity, "island-z", index) * bounds.depth;
    }
    const radius = Math.min(settings.sizeWidth, settings.sizeDepth) / 2;
    const halfWidth = settings.shape === "circle" ? radius : settings.sizeWidth / 2;
    const halfDepth = settings.shape === "circle" ? radius : settings.sizeDepth / 2;
    x = halfWidth * 2 >= bounds.width ? bounds.minX + bounds.width / 2 : Math.max(bounds.minX + halfWidth, Math.min(bounds.maxX - halfWidth, x));
    z = halfDepth * 2 >= bounds.depth ? bounds.minZ + bounds.depth / 2 : Math.max(bounds.minZ + halfDepth, Math.min(bounds.maxZ - halfDepth, z));
    regions.push(settings.shape === "circle" ? { shape: "circle", centerX: x, centerZ: z, radius, weight: settings.contentDensity } : { shape: "rectangle", centerX: x, centerZ: z, width: settings.sizeWidth, depth: settings.sizeDepth, weight: settings.contentDensity });
  }
  return regions;
}
function regionContains(region, x, z) {
  if (region.shape === "circle") {
    const dx = x - region.centerX;
    const dz = z - region.centerZ;
    return dx * dx + dz * dz <= region.radius * region.radius;
  }
  return Math.abs(x - region.centerX) <= region.width / 2 && Math.abs(z - region.centerZ) <= region.depth / 2;
}
function resolveCoverage(bounds, spec, islands, x, z) {
  const tolerance = 1e-8;
  if (x < bounds.minX - tolerance || x > bounds.maxX + tolerance || z < bounds.minZ - tolerance || z > bounds.maxZ + tolerance)
    return 0;
  if (bounds.boundary.kind === "disc" && Math.hypot(x, z) > bounds.boundary.radius + tolerance)
    return 0;
  if (bounds.boundary.kind === "half-planes" && bounds.boundary.edges.some((edge) => x * edge.normalX + z * edge.normalZ > edge.offset + tolerance))
    return 0;
  if (spec.excludes.some((region) => regionContains(region, x, z)))
    return 0;
  const includeWeight = spec.includes.length === 0 ? 1 : spec.includes.reduce((weight, region) => regionContains(region, x, z) ? Math.max(weight, region.weight ?? 1) : weight, 0);
  if (includeWeight === 0)
    return 0;
  const islandWeight = spec.mode === "all" ? 1 : islands.reduce((weight, region) => regionContains(region, x, z) ? Math.max(weight, region.weight ?? 1) : weight, 0);
  return spec.weight * includeWeight * islandWeight;
}
function generateViewerEnvironmentContentCells(bounds, spec, identity, cellSize, qualityRatio = 1) {
  if (!finite(cellSize) || cellSize <= 0 || !finite(qualityRatio) || qualityRatio < 0 || qualityRatio > 1) {
    throw new RangeError("Invalid environment cell size or quality ratio");
  }
  validateAreaInputs(bounds, spec);
  validateIdentity(identity);
  const minColumn = Math.floor(bounds.minX / cellSize);
  const maxColumn = Math.ceil(bounds.maxX / cellSize) - 1;
  const minRow = Math.floor(bounds.minZ / cellSize);
  const maxRow = Math.ceil(bounds.maxZ / cellSize) - 1;
  if (![minColumn, maxColumn, minRow, maxRow].every(Number.isSafeInteger)) {
    throw new RangeError("Environment cell addresses exceed safe integer range");
  }
  const count = (maxColumn - minColumn + 1) * (maxRow - minRow + 1);
  if (!Number.isSafeInteger(count) || count > 1e6) {
    throw new RangeError("Environment cell count exceeds the generation limit of 1000000");
  }
  const islandCount = spec.mode === "islands" && spec.islands ? spec.islands.count : 0;
  const regionCount = spec.includes.length + spec.excludes.length + islandCount;
  if (count * regionCount > 2e7) {
    throw new RangeError("Environment area evaluation exceeds the generation limit of 20000000 checks");
  }
  if (qualityRatio === 0)
    return [];
  const islands = generateRegions(bounds, spec, identity);
  const cells = [];
  for (let row = minRow; row <= maxRow; row++) {
    for (let column = minColumn; column <= maxColumn; column++) {
      if (sample(identity, "quality", column, row) >= qualityRatio)
        continue;
      const x = (column + sample(identity, "cell-x", column, row)) * cellSize;
      const z = (row + sample(identity, "cell-z", column, row)) * cellSize;
      const coverage = resolveCoverage(bounds, spec, islands, x, z);
      if (coverage <= 0)
        continue;
      cells.push({ addressX: column, addressZ: row, x, z, coverage });
    }
  }
  return cells;
}

// apps/artworks-3d-viewer-runtime/dist/navigation/dodecahedron-world.js
var GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;
var ICOHEDRON_VERTICES = [
  { x: -1, y: GOLDEN_RATIO, z: 0 },
  { x: 1, y: GOLDEN_RATIO, z: 0 },
  { x: -1, y: -GOLDEN_RATIO, z: 0 },
  { x: 1, y: -GOLDEN_RATIO, z: 0 },
  { x: 0, y: -1, z: GOLDEN_RATIO },
  { x: 0, y: 1, z: GOLDEN_RATIO },
  { x: 0, y: -1, z: -GOLDEN_RATIO },
  { x: 0, y: 1, z: -GOLDEN_RATIO },
  { x: GOLDEN_RATIO, y: 0, z: -1 },
  { x: GOLDEN_RATIO, y: 0, z: 1 },
  { x: -GOLDEN_RATIO, y: 0, z: -1 },
  { x: -GOLDEN_RATIO, y: 0, z: 1 }
];
function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}
function squaredDistance(left, right) {
  return (left.x - right.x) ** 2 + (left.y - right.y) ** 2 + (left.z - right.z) ** 2;
}
function getStableSegmentId(index) {
  return `dodecahedron-segment-${String(index + 1).padStart(2, "0")}`;
}
function createDodecahedronSegments() {
  const normals = ICOHEDRON_VERTICES.map(normalize);
  const edgeLengthSquared = 4;
  const segmentIds = normals.map((_, index) => getStableSegmentId(index));
  const neighborIndexes = normals.map((normal, index) => normals.map((candidate, candidateIndex) => ({ candidateIndex, distance: squaredDistance(ICOHEDRON_VERTICES[index], ICOHEDRON_VERTICES[candidateIndex]) })).filter(({ candidateIndex, distance }) => candidateIndex !== index && Math.abs(distance - edgeLengthSquared) < 1e-6).sort((left, right) => left.candidateIndex - right.candidateIndex).map(({ candidateIndex }) => candidateIndex));
  return normals.map((normal, index) => ({
    id: segmentIds[index],
    normal,
    edges: neighborIndexes[index].map((neighborIndex, edgeIndex) => ({
      edgeIndex,
      neighborSegmentId: segmentIds[neighborIndex],
      neighborEdgeIndex: neighborIndexes[neighborIndex].indexOf(index)
    }))
  }));
}
var VIEWER_DODECAHEDRON_SEGMENTS = createDodecahedronSegments();
var VIEWER_DODECAHEDRON_CENTRAL_SEGMENT_ID = VIEWER_DODECAHEDRON_SEGMENTS[0].id;

// apps/artworks-studio-plugins-public/artworks-studio-plugin-effect-weather/src/index.ts
var protocolVersion = 1;
var pluginId = "artworks-studio-plugin-effect-weather";
var providers = [
  {
    id: "community-scene-rain",
    displayName: "Community Procedural Rain",
    pluginId,
    priority: 100,
    replacesKinds: ["rain"],
    defaults: { intensity: 0.6, speed: 8, size: 0.025, windSensitivity: 0.7 },
    schema: [
      { key: "intensity", label: "Regenintensit\xE4t", type: "number", min: 0, max: 1, step: 0.05 },
      { key: "speed", label: "Fallgeschwindigkeit", type: "number", min: 0, max: 20, step: 0.25 },
      { key: "size", label: "Tropfengr\xF6\xDFe", type: "number", min: 0.01, max: 0.2, step: 5e-3 },
      { key: "windSensitivity", label: "Windempfindlichkeit", type: "number", min: 0, max: 1, step: 0.05 }
    ]
  },
  {
    id: "community-scene-particles",
    displayName: "Community Flying Particles",
    pluginId,
    priority: 100,
    replacesKinds: ["particles"],
    defaults: { intensity: 0.5, speed: 1.2, size: 0.06, windSensitivity: 0.45 },
    schema: [
      { key: "intensity", label: "Dichte", type: "number", min: 0, max: 1, step: 0.05 },
      { key: "speed", label: "Geschwindigkeit", type: "number", min: 0, max: 5, step: 0.1 },
      { key: "size", label: "Partikelgr\xF6\xDFe", type: "number", min: 0.01, max: 0.5, step: 0.01 },
      { key: "windSensitivity", label: "Windempfindlichkeit", type: "number", min: 0, max: 1, step: 0.05 }
    ]
  }
];
function getSegment(context) {
  return context.environmentSegment?.segment ?? {
    ...context.bounds,
    frame: { matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], up: [0, 1, 0] },
    boundary: { kind: "rectangle" }
  };
}
function positionToWorld(frame, x, y, z) {
  const matrix = frame.matrix;
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]
  ];
}
function createParticles(context, config, instance, kind) {
  const segment = getSegment(context);
  const seed = instance.seed ?? 1;
  const intensity = typeof config.intensity === "number" ? Math.max(0, Math.min(1, config.intensity)) : 0.6;
  const speed = typeof config.speed === "number" ? Math.max(0, config.speed) : kind === "rain" ? 8 : 1.2;
  const size = typeof config.size === "number" ? Math.max(0.01, config.size) : kind === "rain" ? 0.025 : 0.06;
  const area = instance.area ?? { mode: "all", weight: 1, includes: [], excludes: [] };
  const qualityRatio = context.qualityLevel === "high" ? 1 : context.qualityLevel === "medium" ? 0.45 : 0.17;
  const countLimit = context.qualityLevel === "high" ? 2200 : context.qualityLevel === "medium" ? 1100 : 420;
  const cells = generateViewerEnvironmentContentCells(
    segment,
    area,
    { seed, instanceId: instance.instanceId, segmentId: context.environmentSegment?.segmentId ?? "flat-segment" },
    resolveViewerEnvironmentCellSize(segment, kind === "rain" ? 1.8 : 2.4, 2200),
    qualityRatio
  ).slice(0, countLimit);
  const particles = cells.flatMap((cell, index) => {
    const sample2 = ((seed ^ Math.imul(index + 1, 73244475)) >>> 0) / 4294967295;
    if (sample2 > intensity) return [];
    const position = positionToWorld(segment.frame, cell.x, 6 + index % 18 * 0.7, cell.z);
    return [{
      key: `${instance.instanceId}-${kind}-${index}`,
      position,
      velocity: kind === "rain" ? [0.12, -speed, 0] : [0.25 + sample2 * 0.6, 0.08 + sample2 * 0.2, (sample2 - 0.5) * 0.4],
      size,
      color: kind === "rain" ? "#90b7c6" : "#d6c28b",
      opacity: kind === "rain" ? 0.62 : 0.78
    }];
  });
  const windSensitivity = typeof config.windSensitivity === "number" ? config.windSensitivity : kind === "rain" ? 0.7 : 0.45;
  return kind === "rain" ? { kind, particles, intensity, volume: { width: segment.width, height: 18, depth: segment.depth }, windSensitivity } : { kind, particles, volume: { width: segment.width, height: 12, depth: segment.depth }, speed, windSensitivity };
}
var src_default = {
  evaluate(input) {
    if (input.protocolVersion !== protocolVersion) {
      throw new TypeError("Invalid weather sandbox request");
    }
    if (input.operation === "describe-scene-effects") {
      if (input.pluginId !== pluginId) throw new TypeError("Invalid weather sandbox plugin id");
      return { protocolVersion, providers };
    }
    const provider = providers.find((candidate) => candidate.id === input.providerId);
    if (input.operation !== "scene-effects" || !provider || !input.context || !input.config || !input.instance) {
      throw new TypeError("Unsupported weather sandbox operation");
    }
    const kind = input.providerId === "community-scene-rain" ? "rain" : "particles";
    return { protocolVersion, effects: [createParticles(input.context, input.config, input.instance, kind)] };
  }
};
export {
  src_default as default
};
