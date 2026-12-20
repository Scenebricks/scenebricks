import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Tip = { x: number; y: number; z: number }
export type Targets = { leftHand: Tip; rightHand: Tip; leftFoot: Tip; rightFoot: Tip }
const up = new T.Vector3(0, 1, 0)
const graphite = '#182435',
  ink = '#101926',
  shell = '#ff5621',
  flash = '#ffbd38',
  ice = '#eaf5f7',
  rubber = '#33475b',
  mint = '#65ffeb'

/** A small articulated climber. Hands target the hold centre and feet target
 * the sole at the toe. Both are specified in the parent's local frame. */
export function createClimber(scene: T.Scene) {
  const root = new T.Group()
  scene.add(root)
  function group(parent: T.Group, x = 0, y = 0, z = 0) {
    const node = new T.Group()
    parent.add(node)
    node.position.set(x, y, z)
    return node
  }
  const materials = new Map<string, T.MeshStandardMaterial>()
  function part(
    parent: T.Group,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.04,
  ) {
    let m = materials.get(color)
    if (!m) {
      m = new T.MeshStandardMaterial({
        color,
        roughness: color === ink ? 0.19 : 0.67,
        metalness: color === ink ? 0.48 : 0.04,
        emissive: color === mint ? color : 0,
        emissiveIntensity: 0.5,
      })
      materials.set(color, m)
    }
    const shape = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m)
    shape.position.set(x, y, z)
    shape.castShadow = shape.receiveShadow = true
    parent.add(shape)
    return shape
  }
  const torso = group(root)
  const head = group(torso, 0, 0.68, -0.045)
  part(torso, graphite, 0, 0, 0, 0.42, 0.22, 0.31, 0.075)
  part(torso, shell, 0, 0.26, -0.018, 0.48, 0.42, 0.335, 0.1)
  part(torso, ink, 0, 0.49, -0.025, 0.31, 0.13, 0.28)
  part(torso, rubber, 0, 0.059, 0, 0.48, 0.1, 0.38)
  part(torso, flash, 0, 0.08, 0, 0.484, 0.028, 0.39)
  part(torso, ice, 0, 0.407, -0.027, 0.48, 0.09, 0.33)
  for (const s of [-1, 1]) {
    part(torso, graphite, s * 0.153, 0.31, -0.022, 0.068, 0.354, 0.36)
    part(torso, flash, s * 0.153, 0.32, -0.2, 0.075, 0.071, 0.03)
    part(torso, ice, s * 0.239, 0.05, 0.044, 0.048, 0.122, 0.086, 0.014)
  }
  // Rescue pack, transponder and helmet.
  part(torso, ink, 0, 0.29, 0.181, 0.371, 0.448, 0.185, 0.058)
  part(torso, '#167779', 0, 0.29, 0.251, 0.337, 0.41, 0.149, 0.055)
  part(torso, ice, 0, 0.305, 0.325, 0.18, 0.052, 0.012)
  part(torso, ice, 0, 0.305, 0.325, 0.052, 0.18, 0.012)
  part(torso, ink, -0.122, 0.55, 0.22, 0.021, 0.24, 0.018)
  part(torso, mint, -0.122, 0.682, 0.22, 0.024, 0.04, 0.022)
  part(head, flash, 0, 0.03, 0, 0.48, 0.458, 0.46, 0.165)
  part(head, shell, 0, 0.029, 0, 0.49, 0.44, 0.467, 0.15)
  part(head, ink, 0, 0, -0.088, 0.5, 0.293, 0.41, 0.13)
  part(head, '#185574', 0, 0.032, -0.144, 0.458, 0.18, 0.311, 0.083)
  part(head, mint, -0.053, 0.076, -0.3, 0.22, 0.021, 0.011)
  part(head, ice, 0, 0.151, 0.12, 0.096, 0.185, 0.226, 0.036)
  part(head, graphite, 0, -0.002, 0.222, 0.23, 0.091, 0.042)
  part(head, mint, 0, 0, 0.246, 0.15, 0.029, 0.011)
  for (const s of [-1, 1]) {
    part(head, graphite, s * 0.245, 0, -0.005, 0.065, 0.181, 0.199)
    part(head, ice, s * 0.279, 0, -0.005, 0.029, 0.112, 0.134)
  }
  const delta = new T.Vector3(),
    pole = new T.Vector3(),
    axis = new T.Vector3(),
    joint = new T.Vector3(),
    start = new T.Vector3(),
    end = new T.Vector3()
  const hints = new T.Group()
  root.add(hints)
  const tipGeometry = new T.SphereGeometry(0.13, 10, 7)
  const tipMaterial = new T.MeshBasicMaterial({
    color: mint,
    wireframe: true,
    depthTest: false,
    transparent: true,
    opacity: 0.6,
  })
  function limb(s: number, hand: boolean) {
    const upper = group(root),
      lower = group(root),
      tip = group(root)
    const l = hand ? 0.336 : 0.392
    const width = hand ? 0.155 : 0.193
    part(upper, graphite, 0, l / 2, 0, width, l + 0.074, width, 0.071)
    part(upper, hand ? shell : rubber, 0, l * 0.26, 0, width + 0.019, l * 0.65, width + 0.014, 0.06)
    part(upper, hand ? ice : ink, 0, l * 0.53, 0, width + 0.024, 0.046, width + 0.017, 0.017)
    part(lower, ink, 0, l / 2, 0, width - 0.02, l + 0.068, width, 0.061)
    part(lower, hand ? ice : graphite, 0, l * 0.45, 0, width + 0.017, l * 0.63, width + 0.02, 0.063)
    part(lower, flash, 0, l * 0.7, 0, width + 0.019, 0.052, width + 0.01)
    if (hand) {
      part(tip, ink, 0, 0, 0, 0.147, 0.165, 0.158)
      part(tip, graphite, -s * 0.057, -0.012, 0.044, 0.079, 0.09, 0.108)
      part(tip, shell, 0, 0.01, 0.077, 0.093, 0.059, 0.032)
    } else {
      part(tip, ink, 0, 0.092, 0.058, 0.189, 0.165, 0.318, 0.059)
      part(tip, rubber, 0, 0.027, 0.058, 0.197, 0.056, 0.322)
      part(tip, shell, 0, 0.095, 0.179, 0.196, 0.069, 0.079)
    }
    const marker = new T.Mesh(tipGeometry, tipMaterial)
    marker.renderOrder = 50
    hints.add(marker)
    function bone(node: T.Group, a: T.Vector3, b: T.Vector3) {
      node.position.copy(a)
      delta.subVectors(b, a)
      node.scale.y = delta.length() / l
      node.quaternion.setFromUnitVectors(up, delta.normalize())
    }
    return (targets: Targets) => {
      const p = hand
        ? s < 0
          ? targets.leftHand
          : targets.rightHand
        : s < 0
          ? targets.leftFoot
          : targets.rightFoot
      tip.position.copy(p)
      marker.position.copy(p)
      start
        .set((hand ? 0.286 : 0.122) * s, hand ? 0.403 : -0.035, hand ? -0.029 : 0)
        .applyQuaternion(torso.quaternion)
      end.copy(p)
      if (!hand) {
        end.y += 0.122
        end.z += 0.105
      }
      axis.subVectors(end, start)
      const d = axis.length()
      axis.normalize()
      pole.set(s * (hand ? 0.97 : 0.75), hand ? -0.79 : 0.05, hand ? 0.57 : -0.87)
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      // Elbows bend out, knees forward. A remote grip can stretch the
      // sleeves slightly instead of separating the gloves from the hold.
      joint
        .lerpVectors(start, end, 0.5)
        .addScaledVector(pole, Math.sqrt(Math.max(0.0003, l * l - d * d * 0.25)))
      bone(upper, start, joint)
      bone(lower, joint, end)
    }
  }
  const parts = [limb(-1, true), limb(1, true), limb(-1, false), limb(1, false)]
  function pose(targets: Targets, lean: number, look: number) {
    torso.rotation.set(-0.12, lean * 1.2, lean)
    head.rotation.set(0.23 + look, lean * 1.4, -lean)
    for (const place of parts) place(targets)
  }
  hints.visible = false
  return { root, pose, hints }
}
