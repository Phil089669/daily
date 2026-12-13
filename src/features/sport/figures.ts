import { lengths, type FigureSpec, type Limb, type Pt } from './figure.ts'

// Drawn exercises for which free-exercise-db has no matching photo. Side view facing right unless `front`;
// the floor is at y = 88 in a 100 × 100 box.

const neckOf = (hip: Pt, torso: number): Pt => [
  hip[0] + Math.sin((torso * Math.PI) / 180) * lengths.torso,
  hip[1] - Math.cos((torso * Math.PI) / 180) * lengths.torso,
]
const from = (point: Pt, dx: number, dy: number): Pt => [point[0] + dx, point[1] + dy]
const arm = (hip: Pt, torso: number, dx: number, dy: number, bend: Pt = [-1, 0]): Limb => ({ to: from(neckOf(hip, torso), dx, dy), bend })

const forwardArm = (hip: Pt, torso: number) => arm(hip, torso, 11, 7, [0, 1])
const backArm = (hip: Pt, torso: number) => arm(hip, torso, -9, 17)

function calfStep(): FigureSpec {
  const low: Pt = [48.1, 49.25]
  const high: Pt = [49.8, 41.5]
  const pose = (hip: Pt, ankle: Pt, foot: number) => ({
    hip,
    torso: 0,
    armN: arm(hip, 0, 1, 22),
    armF: arm(hip, 0, 16, 10, [0, 1]),
    legN: { to: ankle, foot },
    legF: { to: from(hip, -8, 24), foot: 15 },
  })
  return {
    label: 'Auf der Stufenkante: Ferse tief absenken, dann auf den Ballen hochdrücken',
    frames: [pose(low, [48.1, 80.75], 115), pose(high, [49.8, 73], 40)],
    sequence: [
      [1, 1.3],
      [1, 0.5],
      [0, 1.3],
      [0, 0.5],
    ],
    props: [
      { type: 'rect', x: 49, y: 78, w: 17, h: 10, r: 1 },
      { type: 'rect', x: 67, y: 6, w: 3, h: 82 },
    ],
    weight: { at: 'handN' },
  }
}

function calfSeated(): FigureSpec {
  const hip: Pt = [42, 64]
  const pose = (ankle: Pt, foot: number, hand: Pt) => ({
    hip,
    torso: 12,
    armN: { to: hand, bend: [0, 1] as Pt },
    armF: { to: from(hand, -1.5, 0), bend: [0, 1] as Pt },
    legN: { to: ankle, foot, bend: [0, -1] as Pt },
    legF: { to: from(ankle, -1.5, 0), foot, bend: [0, -1] as Pt },
  })
  return {
    label: 'Im Sitzen, Vorfüße erhöht, Hanteln auf den Knien: Fersen heben und senken',
    frames: [pose([59.9, 82.2], 110, [57.5, 63.5]), pose([61.4, 75.4], 45, [57.2, 57])],
    sequence: [
      [1, 1],
      [1, 0.4],
      [0, 1],
      [0, 0.4],
    ],
    props: [
      { type: 'rect', x: 24, y: 66.5, w: 24, h: 3, r: 1 },
      { type: 'line', from: [27, 69.5], to: [27, 88] },
      { type: 'line', from: [45, 69.5], to: [45, 88] },
      { type: 'rect', x: 60, y: 80, w: 13, h: 8, r: 1 },
    ],
    weight: { at: 'handN', offset: [0, 1.5] },
  }
}

function hipThrust(): FigureSpec {
  const pose = (hip: Pt, torso: number, head: number, free: Pt) => ({
    hip,
    torso,
    head,
    armN: { to: from(hip, 0, -4), bend: [0, -1] as Pt },
    armF: { to: from(hip, -1, -4), bend: [0, -1] as Pt },
    legN: { to: [64, 86.5] as Pt, foot: 80, bend: [1, -1] as Pt },
    legF: { to: free, foot: 70, bend: [0, -1] as Pt },
  })
  return {
    label: 'Schultern auf dem Sofa, ein Fuß am Boden: Hüfte hochdrücken und oben halten',
    frames: [pose([47, 76], -43.2, 0, [62, 66]), pose([54.4, 59], -84, 30, [68, 44])],
    sequence: [
      [1, 1],
      [1, 1],
      [0, 1],
      [0, 0.5],
    ],
    props: [{ type: 'rect', x: 4, y: 57, w: 27, h: 31, r: 3 }],
    weight: { at: 'hip', offset: [0, -4.5] },
  }
}

function pogo(): FigureSpec {
  const pose = (hipY: number, foot: number) => {
    const hip: Pt = [50, hipY]
    const ankleY = hipY + 31.8
    return {
      hip,
      torso: 0,
      armN: arm(hip, 0, 5, 19),
      armF: arm(hip, 0, 3, 19),
      legN: { to: [50.5, ankleY] as Pt, foot },
      legF: { to: [49, ankleY] as Pt, foot },
    }
  }
  return {
    label: 'Kleine, schnelle Sprünge nur aus den Füßen, Knie fast gestreckt',
    frames: [pose(51.6, 45), pose(44.6, 35)],
    sequence: [
      [1, 0.2],
      [0, 0.2],
    ],
    props: [{ type: 'ellipse', cx: 51, cy: 88.6, rx: 9, ry: 1.4 }],
  }
}

function sideHops(): FigureSpec {
  const pose = (x: number, hipY: number, stanceY: number, lean: number) => {
    const hip: Pt = [x, hipY]
    return {
      hip,
      torso: lean,
      armN: arm(hip, lean, 10, 17, [1, 0]),
      armF: arm(hip, lean, -10, 17, [-1, 0]),
      legN: { to: [x + 2.5, stanceY] as Pt, foot: 90 },
      legF: { to: [x - 1, hipY + 22] as Pt, foot: -120, bend: [-1, 0] as Pt },
    }
  }
  return {
    label: 'Von vorn: auf einem Bein seitlich über die Linie hin und her springen',
    front: true,
    peak: 2,
    frames: [pose(40, 55.5, 87, -3), pose(50, 48.5, 80, 0), pose(60, 55.5, 87, 3)],
    sequence: [
      [1, 0.18],
      [2, 0.18],
      [2, 0.22],
      [1, 0.18],
      [0, 0.18],
      [0, 0.22],
    ],
    props: [{ type: 'line', from: [50, 84], to: [50, 92] }],
  }
}

function walk(label: string, hipY: number, ankleY: number, foot: number): FigureSpec {
  const hip: Pt = [50, hipY]
  const pose = (nearForward: boolean) => ({
    hip,
    torso: 0,
    armN: arm(hip, 0, nearForward ? -6 : 6, 21),
    armF: arm(hip, 0, nearForward ? 6 : -6, 21),
    legN: { to: [nearForward ? 56 : 44, ankleY] as Pt, foot },
    legF: { to: [nearForward ? 44 : 56, ankleY] as Pt, foot },
  })
  return {
    label,
    frames: [pose(true), pose(false)],
    sequence: [
      [1, 0.55],
      [0, 0.55],
    ],
  }
}

function couchStretch(): FigureSpec {
  const backLeg = { via: [24.5, 86] as Pt, to: [23.5, 70] as Pt, foot: 180 }
  const frontLeg = { to: [56, 86.5] as Pt, foot: 80, bend: [0, -1] as Pt }
  return {
    label: 'Knie an der Sofalehne, anderer Fuß vorn: aufrichten, Po anspannen, Becken nach vorn',
    frames: [
      {
        hip: [33, 73],
        torso: 20,
        armN: { to: [48, 70], bend: [0, 1] },
        armF: { to: [47, 70.5], bend: [0, 1] },
        legN: backLeg,
        legF: frontLeg,
      },
      {
        hip: [36, 71.5],
        torso: -4,
        armN: { to: [39, 68.5], bend: [-1, 0] },
        armF: { to: [38, 68.5], bend: [-1, 0] },
        legN: backLeg,
        legF: frontLeg,
      },
    ],
    sequence: [
      [1, 1.2],
      [1, 2],
      [0, 1.2],
      [0, 0.6],
    ],
    props: [{ type: 'rect', x: 4, y: 44, w: 18, h: 44, r: 3 }],
  }
}

/** Stance on the toes, the other knee up to hip height. */
function skipPose(hip: Pt, torso: number, nearUp: boolean, extended = false) {
  const up = { to: extended ? from(hip, 28, 10) : from(hip, 16, 16), foot: extended ? 80 : 95, bend: [1, -1] as Pt }
  const stance = (dx: number) => ({ to: from(hip, dx, 31), foot: 40 })
  return {
    hip,
    torso,
    armN: nearUp ? backArm(hip, torso) : forwardArm(hip, torso),
    armF: nearUp ? forwardArm(hip, torso) : backArm(hip, torso),
    legN: nearUp ? up : stance(1),
    legF: nearUp ? stance(-1) : up,
  }
}

function aSkip(): FigureSpec {
  const hip: Pt = [48, 52]
  return {
    label: 'Knie zügig bis Hüfthöhe, auf dem Vorfuß unter dem Körper aufsetzen',
    frames: [skipPose(hip, 3, true), skipPose(hip, 3, false)],
    sequence: [
      [1, 0.32],
      [0, 0.32],
    ],
  }
}

function bSkip(): FigureSpec {
  const hip: Pt = [44, 52]
  const down = {
    hip,
    torso: 3,
    armN: arm(hip, 3, 2, 20),
    armF: arm(hip, 3, 0, 20),
    legN: { to: from(hip, 1, 31), foot: 40 },
    legF: { to: from(hip, -1, 31), foot: 40 },
  }
  return {
    label: 'Knie heben, Unterschenkel nach vorn schwingen und greifend unter den Körper ziehen',
    peak: 2,
    frames: [down, skipPose(hip, 3, true), skipPose(hip, 3, true, true), skipPose(hip, 3, false), skipPose(hip, 3, false, true)],
    sequence: [
      [1, 0.22],
      [2, 0.18],
      [0, 0.22],
      [3, 0.22],
      [4, 0.18],
      [0, 0.22],
    ],
  }
}

function sprint(): FigureSpec {
  const hip: Pt = [48, 53]
  const torso = 14
  const pose = (nearDrive: boolean) => {
    const drive = { to: from(hip, 15, 13), foot: 100, bend: [1, -1] as Pt }
    const push = { to: from(hip, -13, 31), foot: 30 }
    const front = arm(hip, torso, 12, 4, [0, 1])
    const back = arm(hip, torso, -8, 18)
    return { hip, torso, armN: nearDrive ? back : front, armF: nearDrive ? front : back, legN: nearDrive ? drive : push, legF: nearDrive ? push : drive }
  }
  return {
    label: 'Leicht nach vorn geneigt, Knie kräftig nach vorn, Arme gegengleich',
    frames: [pose(true), pose(false)],
    sequence: [
      [1, 0.28],
      [0, 0.28],
    ],
  }
}

export const figures: Record<string, FigureSpec> = {
  'calf-step': calfStep(),
  'calf-seated': calfSeated(),
  'hip-thrust': hipThrust(),
  pogo: pogo(),
  'side-hops': sideHops(),
  'toe-walk': walk('Auf den Zehenballen gehen, Fersen hoch, Knie gestreckt', 51.2, 82.7, 35),
  'heel-walk': walk('Auf den Fersen gehen, Zehen und Vorfuß hochgezogen', 54.6, 86, 135),
  'couch-stretch': couchStretch(),
  'a-skip': aSkip(),
  'b-skip': bSkip(),
  sprint: sprint(),
}

/** Short foot is about the arch, so it gets a close-up of the foot instead of a whole figure. */
export const shortFootLabel = 'Fußballen Richtung Ferse ziehen, das Gewölbe hebt sich, die Zehen bleiben lang'
