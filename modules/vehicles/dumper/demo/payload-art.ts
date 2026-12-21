import type RAPIER from '@dimforge/rapier3d-compat'
import * as T from 'three'

const earth = ['#884626', '#a3542c', '#874531', '#b06c35', '#71422c', '#8b553a', '#b8824d', '#95532d']

function stone() {
  const geometry = new T.IcosahedronGeometry(1, 1)
  const points = geometry.getAttribute('position')
  const shades = new T.BufferAttribute(new Float32Array(points.count * 3), 3)
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i)
    // Warp the shared corners towards a rounded box. Equal points keep
    // equal offsets, even along seams between the flat-shaded triangles.
    const rough = 0.97 + 0.08 * Math.sin(21 * x + 54 * y + 75 * z)
    const k = rough / (x ** 4 + y ** 4 + z ** 4) ** 0.25
    points.setXYZ(i, x * k, y * k, z * k)
    const value = 0.94 + 0.15 * Math.sin(Math.floor(i / 3) * 37.13)
    shades.setXYZ(i, value, value, value)
  }
  geometry.setAttribute('color', shades)
  geometry.computeVertexNormals()
  return geometry
}

/** One instanced draw. Reserve capacity for a live list of newly dumped clods.
 * All graphics resources belong to the host scene. */
export function createPayloadArt(
  scene: T.Scene,
  bodies: readonly RAPIER.RigidBody[],
  capacity = bodies.length,
) {
  if (!Number.isSafeInteger(capacity) || capacity < bodies.length)
    throw RangeError('Insufficient payload instance capacity')
  const mesh = new T.InstancedMesh(
    stone(),
    new T.MeshStandardMaterial({
      roughness: 1,
      vertexColors: true,
      flatShading: true,
    }),
    capacity,
  )
  mesh.name = 'Loose rock load'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < capacity; i++)
    mesh.setColorAt(i, new T.Color(earth[(i * 5 + Math.floor(i / 5)) % earth.length]))
  const local: { body: RAPIER.RigidBody; transform: T.Matrix4 }[] = []
  function dimensions(body: RAPIER.RigidBody, i: number) {
    const shape = body.collider(0)
    const half = shape.halfExtents()
    if (!half) throw TypeError('Expected a cuboid payload')
    const border = shape.roundRadius()
    // Quarter-turns change the exposed faces while preserving the physics bounds.
    const twist = new T.Euler(((i % 4) * Math.PI) / 2, (Math.floor(i / 4) * Math.PI) / 2, 0)
    return new T.Matrix4()
      .makeScale(half.x + border, half.y + border, half.z + border)
      .multiply(new T.Matrix4().makeRotationFromEuler(twist))
  }
  scene.add(mesh)
  const matrix = new T.Matrix4(),
    rotation = new T.Quaternion(),
    position = new T.Vector3()
  function update() {
    if (bodies.length > capacity) throw RangeError('Payload instance capacity exceeded')
    mesh.count = bodies.length
    mesh.visible = mesh.count > 0
    local.length = mesh.count
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i]
      if (local[i]?.body !== body) local[i] = { body, transform: dimensions(body, i) }
      body.rotation(rotation)
      body.translation(position)
      matrix.makeRotationFromQuaternion(rotation).setPosition(position).multiply(local[i].transform)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  update()
  return { update }
}
