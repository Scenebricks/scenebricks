import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// All character parts share a small ramp. Low direct light leaves cool sky fill visible.
export function makeInk() {
  // Narrow transitions between three light bands retain the flat graphic shapes in motion.
  const levels = new Uint8Array([4, 4, 7, 8, 11, 12, 20, 24, 37, 68, 77, 143, 151, 160, 224, 252])
  const ramp = new T.DataTexture(levels, levels.length, 1, T.RedFormat)
  ramp.magFilter = ramp.minFilter = T.LinearFilter
  ramp.needsUpdate = true
  const pigment = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp })
  // WebGL accent in camera space. Keep the underlying toon shading in other renderers.
  pigment.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float edgeLight; varying float vEdgeLight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEdgeLight = edgeLight;',
      )
    shader.fragmentShader =
      'varying float vEdgeLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float grazing = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float topLeft = vEdgeLight * smoothstep(0.32, 0.82, dot(normal.xy, vec2(-0.89, 0.46)));
        float key = topLeft * (0.30 * grazing * grazing + smoothstep(0.44, 0.72, grazing));
        // Warm reflected sunlight on the cuffs and a broad sky highlight on the shoulders.
        float shoulder = smoothstep(0.04, 0.78, normal.y);
        outgoingLight += diffuseColor.rgb * vec3(0.15, 0.27, 0.28) * shoulder;
        outgoingLight += vec3(0.12, 0.028, 0.007) * topLeft * smoothstep(0.16, 0.49, grazing);
        // Let warm bounce reach the chin, soles and underside of the cream markings.
        outgoingLight += diffuseColor.rgb * vec3(0.27, 0.135, 0.047) * clamp(-normal.y,0.0,1.0);
        outgoingLight += vec3(1.31, 0.32, 0.04) * key * (0.93 + diffuseColor.r);
        outgoingLight += vec3(1.0, 0.86, 0.49) * topLeft * smoothstep(0.61, 0.78, grazing);
        outgoingLight += vec3(0.035, 0.06, 0.10) * grazing * grazing * max(0.0, normal.x);
        #include <opaque_fragment>
      `,
      )
  }
  const border = new T.MeshBasicMaterial({ color: '#2e1924', side: T.BackSide })
  return {
    pigment,
    border,
    dispose() {
      ramp.dispose()
      pigment.dispose()
      border.dispose()
    },
  }
}
export type Ink = ReturnType<typeof makeInk>
type Point = [number, number, number]
export type Ring = [y: number, radius: number, depth?: number, offsetZ?: number, fold?: number]

/** A single vertex-coloured draw per articulated section, plus an optional ink silhouette. */
export class Part {
  private fills: T.BufferGeometry[] = []
  private strokes: T.BufferGeometry[] = []
  private ink: Ink
  constructor(ink: Ink) {
    this.ink = ink
  }
  add(
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
    outline = 0.004,
  ) {
    if (!g.index) throw new Error('Indexed geometry required')
    g.deleteAttribute('uv')
    g.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x, y, z)
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal')
    const tint = new T.Color(color),
      c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const shade = 0.9 + 0.1 * n.getY(i)
      c[3 * i] = tint.r * shade
      c[3 * i + 1] = tint.g * shade
      c[3 * i + 2] = tint.b * shade
    }
    if (outline > 0) {
      const rim = g.clone(),
        verts = rim.getAttribute('position')
      for (let i = 0; i < verts.count; i++)
        verts.setXYZ(
          i,
          p.getX(i) + outline * n.getX(i),
          p.getY(i) + outline * n.getY(i),
          p.getZ(i) + outline * n.getZ(i),
        )
      this.strokes.push(rim)
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    this.fills.push(g)
  }
  oval(
    color: string,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
    sides = 12,
    stroke = 0,
  ) {
    this.add(
      new T.SphereGeometry(1, sides, Math.max(6, Math.round(sides * 0.62))).scale(rx, ry, rz),
      color,
      x,
      y,
      z,
      roll,
      yaw,
      pitch,
      stroke,
    )
  }
  box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
    stroke = 0,
  ) {
    const raw = new RoundedBoxGeometry(w, h, d, 1, r)
    raw.setIndex(Array.from({ length: raw.attributes.position.count }, (_, i) => i))
    this.add(raw, color, x, y, z, roll, yaw, pitch, stroke)
  }
  // An elliptical loft for fabric, hems, ear tufts and soft rounded panels.
  loft(color: string, rings: Ring[], x = 0, y = 0, z = 0, roll = 0, yaw = 0, pitch = 0, stroke = 0.004) {
    const v: number[] = [],
      indices: number[] = []
    const sides = 18
    for (const [j, [h, rx, rz = rx, depth = 0, fold = 0]] of rings.entries()) {
      for (let i = 0; i < sides; i++) {
        const a = (2 * Math.PI * i) / sides
        // Twist the folds up the sleeve, leaving trim and joint rings untouched.
        const pleat = fold * (0.58 * Math.cos(3 * a + 9 * h) + 0.42 * Math.sin(5 * a - 12 * h))
        const seam = fold * 0.58 * Math.sin(2 * a + 4 * h)
        v.push((rx + pleat) * Math.cos(a), h + seam, depth + (rz + pleat) * Math.sin(a))
        if (j) {
          const k = j * sides + i,
            next = j * sides + ((i + 1) % sides)
          indices.push(k - sides, k, next, next, next - sides, k - sides)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    this.add(g, color, x, y, z, roll, yaw, pitch, stroke)
  }
  line(color: string, r: number, ...points: Point[]) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    this.add(new T.TubeGeometry(curve, points.length * 2, r, 6, false), color, 0, 0, 0, 0, 0, 0, 0)
  }
  /** Paint the most recent panel before it is merged, in local joint coordinates. */
  dye(paint: (x: number, y: number, z: number, i: number) => number) {
    const g = this.fills.at(-1)!
    const v = g.getAttribute('position')
    const c = g.getAttribute('color')
    for (let i = 0; i < v.count; i++) {
      const gain = paint(v.getX(i), v.getY(i), v.getZ(i), i)
      c.setXYZ(i, c.getX(i) * gain, c.getY(i) * gain, c.getZ(i) * gain)
    }
  }
  finish(parent: T.Object3D, name: string, edgeLight = 1) {
    const group = new T.Group()
    group.name = name
    parent.add(group)
    const geometry = mergeGeometries(this.fills)
    // Keep internal seams and inset panels from catching the full silhouette light.
    const intensity = new Float32Array(geometry.getAttribute('position').count).fill(edgeLight)
    geometry.setAttribute('edgeLight', new T.BufferAttribute(intensity, 1))
    const mesh = new T.Mesh(geometry, this.ink.pigment)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    if (this.strokes.length) group.add(new T.Mesh(mergeGeometries(this.strokes), this.ink.border))
    for (const g of [...this.strokes, ...this.fills]) g.dispose()
    this.fills = []
    this.strokes = []
    return group
  }
}
