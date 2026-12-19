import { Object3D } from 'three'
import { advance } from './index'

const object = new Object3D()
advance(object, 1 / 60, 1) // Typical render loop tick, seconds and radians/second.
