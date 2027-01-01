import * as THREE from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import './style.css'

// ─────────────────────────────────────────────
// Device detection
// ─────────────────────────────────────────────
const isMobile = ('ontouchstart' in window) || navigator.maxTouchPoints > 0

// ─────────────────────────────────────────────
// Game state
// ─────────────────────────────────────────────
const state = {
  health: 100,
  ammo: 30,
  reserve: 90,
  isPlaying: false,
  isShooting: false,
  lastShot: 0,
  fireRate: 120, // ms between shots
}

// ─────────────────────────────────────────────
// Scene setup
// ─────────────────────────────────────────────
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1e26)
scene.fog = new THREE.Fog(0x1a1e26, 12, 45)

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(0, 1.6, 0)

// Euler for mobile look (yaw / pitch)
const euler = new THREE.Euler(0, 0, 0, 'YXZ')
const PI_2 = Math.PI / 2

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.getElementById('app')!.appendChild(renderer.domElement)

// ─────────────────────────────────────────────
// Lights (tactical / Ready or Not mood)
// ─────────────────────────────────────────────
const ambient = new THREE.AmbientLight(0x404850, 0.45)
scene.add(ambient)

const dirLight = new THREE.DirectionalLight(0xfff4e6, 0.7)
dirLight.position.set(8, 18, 6)
dirLight.castShadow = true
dirLight.shadow.mapSize.set(2048, 2048)
dirLight.shadow.camera.near = 1
dirLight.shadow.camera.far = 40
dirLight.shadow.camera.left = -15
dirLight.shadow.camera.right = 15
dirLight.shadow.camera.top = 15
dirLight.shadow.camera.bottom = -15
scene.add(dirLight)

const hemi = new THREE.HemisphereLight(0x8899aa, 0x222222, 0.35)
scene.add(hemi)

// ─────────────────────────────────────────────
// World – simple test building (Phase 1)
// ─────────────────────────────────────────────
function createWall(w: number, h: number, d: number, x: number, y: number, z: number, rotY = 0) {
  const geo = new THREE.BoxGeometry(w, h, d)
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a3f4a,
    roughness: 0.85,
    metalness: 0.05,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  mesh.rotation.y = rotY
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

const floorGeo = new THREE.PlaneGeometry(30, 30)
const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.9 })
const floor = new THREE.Mesh(floorGeo, floorMat)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

const wallH = 3.2
createWall(30, wallH, 0.4, 0, wallH / 2, -15)
createWall(30, wallH, 0.4, 0, wallH / 2, 15)
createWall(0.4, wallH, 30, -15, wallH / 2, 0)
createWall(0.4, wallH, 30, 15, wallH / 2, 0)

createWall(12, wallH, 0.35, -6, wallH / 2, 0)
createWall(8, wallH, 0.35, 7, wallH / 2, -5)
createWall(0.35, wallH, 10, 2, wallH / 2, 5)

// Simple collision boxes (AABB) for walls + crates
// Format: { minX, maxX, minZ, maxZ }
const colliders: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  // Outer walls (thickened a bit for player radius)
  { minX: -15.4, maxX: 15.4, minZ: -15.4, maxZ: -14.6 }, // back
  { minX: -15.4, maxX: 15.4, minZ: 14.6, maxZ: 15.4 },   // front
  { minX: -15.4, maxX: -14.6, minZ: -15.4, maxZ: 15.4 }, // left
  { minX: 14.6, maxX: 15.4, minZ: -15.4, maxZ: 15.4 },   // right
  // Internal walls
  { minX: -12.2, maxX: 0.2, minZ: -0.3, maxZ: 0.3 },     // horizontal divider
  { minX: 2.8, maxX: 11.2, minZ: -5.3, maxZ: -4.7 },     // other horizontal
  { minX: 1.7, maxX: 2.3, minZ: 0, maxZ: 10 },           // vertical
]

function addCrateCollider(x: number, z: number, scale = 1) {
  const s = 0.55 * scale + 0.15 // half-size + player padding
  colliders.push({ minX: x - s, maxX: x + s, minZ: z - s, maxZ: z + s })
}

function createCrate(x: number, z: number, scale = 1) {
  const geo = new THREE.BoxGeometry(1.1 * scale, 1.1 * scale, 1.1 * scale)
  const mat = new THREE.MeshStandardMaterial({ color: 0x5c4a32, roughness: 0.7 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(x, 0.55 * scale, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
  addCrateCollider(x, z, scale)
}
createCrate(-4, -3)
createCrate(-5.2, -2.8, 0.8)
createCrate(6, 4)
createCrate(8, -7)
createCrate(-8, 8)

// ─────────────────────────────────────────────
// Dummy targets (grouped so head + body die together)
// ─────────────────────────────────────────────
const targets: THREE.Group[] = []
function createTarget(x: number, z: number) {
  const group = new THREE.Group()
  group.position.set(x, 0, z)

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.4, 1.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x8b2e2e })
  )
  body.position.y = 0.75
  body.castShadow = true
  group.add(body)

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xc4a484 })
  )
  head.position.y = 1.7
  head.castShadow = true
  group.add(head)

  group.userData.isTarget = true
  group.userData.health = 100
  group.userData.body = body
  scene.add(group)
  targets.push(group)
}
createTarget(-8, -8)
createTarget(9, 6)
createTarget(0, -10)
createTarget(10, -4)

// ─────────────────────────────────────────────
// Desktop controls (PointerLock)
// ─────────────────────────────────────────────
const controls = new PointerLockControls(camera, document.body)

const velocity = new THREE.Vector3()
const direction = new THREE.Vector3()
const move = { forward: false, backward: false, left: false, right: false, sprint: false }

// Keyboard
document.addEventListener('keydown', (e) => {
  if (!state.isPlaying && !isMobile) return
  switch (e.code) {
    case 'KeyW': move.forward = true; break
    case 'KeyS': move.backward = true; break
    case 'KeyA': move.left = true; break
    case 'KeyD': move.right = true; break
    case 'ShiftLeft': move.sprint = true; break
    case 'KeyR': reload(); break
  }
})

document.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': move.forward = false; break
    case 'KeyS': move.backward = false; break
    case 'KeyA': move.left = false; break
    case 'KeyD': move.right = false; break
    case 'ShiftLeft': move.sprint = false; break
  }
})

// Desktop shooting
document.addEventListener('mousedown', (e) => {
  if (!state.isPlaying || isMobile || e.button !== 0) return
  state.isShooting = true
  shoot()
})
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.isShooting = false
})

// ─────────────────────────────────────────────
// Mobile controls
// ─────────────────────────────────────────────
let joystickActive = false
let joystickVec = { x: 0, y: 0 } // -1 to 1
let lookTouchId: number | null = null
let lastLookX = 0
let lastLookY = 0
const lookSensitivity = 0.0045

function setupMobileControls() {
  const container = document.createElement('div')
  container.id = 'mobile-controls'
  container.innerHTML = `
    <div class="joystick-zone" id="joystick-zone">
      <div class="joystick-base">
        <div class="joystick-knob" id="joystick-knob"></div>
      </div>
    </div>
    <div class="look-zone" id="look-zone"></div>
    <button class="mobile-btn" id="btn-fire">FIRE</button>
    <button class="mobile-btn" id="btn-reload">RELOAD</button>
    <button class="mobile-btn" id="btn-sprint">SPRINT</button>
  `
  document.body.appendChild(container)

  const zone = document.getElementById('joystick-zone')!
  const knob = document.getElementById('joystick-knob')!
  const lookZone = document.getElementById('look-zone')!
  const btnFire = document.getElementById('btn-fire')!
  const btnReload = document.getElementById('btn-reload')!
  const btnSprint = document.getElementById('btn-sprint')!

  // Joystick
  const maxDist = 42

  function updateJoystick(clientX: number, clientY: number) {
    const rect = zone.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let dx = clientX - cx
    let dy = clientY - cy
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist > maxDist) {
      dx = (dx / dist) * maxDist
      dy = (dy / dist) * maxDist
    }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`
    joystickVec.x = dx / maxDist
    joystickVec.y = dy / maxDist
  }

  function resetJoystick() {
    knob.style.transform = 'translate(-50%, -50%)'
    joystickVec.x = 0
    joystickVec.y = 0
    joystickActive = false
  }

  zone.addEventListener('touchstart', (e) => {
    e.preventDefault()
    joystickActive = true
    const t = e.changedTouches[0]
    updateJoystick(t.clientX, t.clientY)
  }, { passive: false })

  zone.addEventListener('touchmove', (e) => {
    e.preventDefault()
    if (!joystickActive) return
    const t = e.changedTouches[0]
    updateJoystick(t.clientX, t.clientY)
  }, { passive: false })

  zone.addEventListener('touchend', (e) => {
    e.preventDefault()
    resetJoystick()
  }, { passive: false })

  zone.addEventListener('touchcancel', resetJoystick)

  // Look (right side drag)
  lookZone.addEventListener('touchstart', (e) => {
    e.preventDefault()
    const t = e.changedTouches[0]
    lookTouchId = t.identifier
    lastLookX = t.clientX
    lastLookY = t.clientY
  }, { passive: false })

  lookZone.addEventListener('touchmove', (e) => {
    e.preventDefault()
    if (lookTouchId === null) return
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastLookX
        const dy = t.clientY - lastLookY
        lastLookX = t.clientX
        lastLookY = t.clientY

        euler.setFromQuaternion(camera.quaternion)
        euler.y -= dx * lookSensitivity
        euler.x -= dy * lookSensitivity
        euler.x = Math.max(-PI_2 + 0.1, Math.min(PI_2 - 0.1, euler.x))
        camera.quaternion.setFromEuler(euler)
        break
      }
    }
  }, { passive: false })

  lookZone.addEventListener('touchend', (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId) {
        lookTouchId = null
        break
      }
    }
  })

  // Fire button
  const startFire = (e: Event) => {
    e.preventDefault()
    state.isShooting = true
    btnFire.classList.add('active')
    shoot()
  }
  const stopFire = () => {
    state.isShooting = false
    btnFire.classList.remove('active')
  }
  btnFire.addEventListener('touchstart', startFire, { passive: false })
  btnFire.addEventListener('touchend', stopFire)
  btnFire.addEventListener('touchcancel', stopFire)

  // Reload
  btnReload.addEventListener('touchstart', (e) => {
    e.preventDefault()
    reload()
  }, { passive: false })

  // Sprint
  btnSprint.addEventListener('touchstart', (e) => {
    e.preventDefault()
    move.sprint = true
    btnSprint.classList.add('active')
  }, { passive: false })
  btnSprint.addEventListener('touchend', () => {
    move.sprint = false
    btnSprint.classList.remove('active')
  })
  btnSprint.addEventListener('touchcancel', () => {
    move.sprint = false
    btnSprint.classList.remove('active')
  })
}

if (isMobile) {
  setupMobileControls()
}

// ─────────────────────────────────────────────
// Shooting & combat
// ─────────────────────────────────────────────
const raycaster = new THREE.Raycaster()
const hitMarker = document.createElement('div')
hitMarker.id = 'hit-marker'
document.body.appendChild(hitMarker)

function shoot() {
  if (state.ammo <= 0 || !state.isPlaying) return
  const now = performance.now()
  if (now - state.lastShot < state.fireRate) return

  state.lastShot = now
  state.ammo--
  updateHUD()

  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera)
  // recursive: true so we hit children (body/head) inside the group
  const intersects = raycaster.intersectObjects(targets, true)

  if (intersects.length > 0) {
    // Walk up to the group
    let obj: THREE.Object3D | null = intersects[0].object
    while (obj && !obj.userData.isTarget) {
      obj = obj.parent
    }
    if (obj && obj.userData.isTarget && obj.userData.health > 0) {
      obj.userData.health -= 35
      showHitMarker()

      // Flash the body
      const body = obj.userData.body as THREE.Mesh
      if (body) {
        const mat = body.material as THREE.MeshStandardMaterial
        mat.emissive.setHex(0x440000)
        setTimeout(() => mat.emissive.setHex(0x000000), 80)
      }

      if (obj.userData.health <= 0) {
        obj.visible = false // hides whole group (body + head)
      }
    }
  }
}

function showHitMarker() {
  hitMarker.classList.add('visible')
  setTimeout(() => hitMarker.classList.remove('visible'), 90)
}

function reload() {
  if (state.reserve <= 0 || state.ammo === 30) return
  const needed = 30 - state.ammo
  const take = Math.min(needed, state.reserve)
  state.ammo += take
  state.reserve -= take
  updateHUD()
}

// ─────────────────────────────────────────────
// HUD
// ─────────────────────────────────────────────
const hud = document.createElement('div')
hud.id = 'hud'
hud.innerHTML = `
  <div id="crosshair"></div>
  <div id="ammo">30 <span style="font-size:16px;opacity:0.7">/ 90</span></div>
  <div id="health">HP 100</div>
`
document.body.appendChild(hud)

function updateHUD() {
  const ammoEl = document.getElementById('ammo')
  const healthEl = document.getElementById('health')
  if (ammoEl) ammoEl.innerHTML = `${state.ammo} <span style="font-size:16px;opacity:0.7">/ ${state.reserve}</span>`
  if (healthEl) healthEl.textContent = `HP ${state.health}`
}

// ─────────────────────────────────────────────
// Start screen
// ─────────────────────────────────────────────
const instructions = document.createElement('div')
instructions.id = 'instructions'

if (isMobile) {
  instructions.innerHTML = `
    <h1>SWAT CLEAR</h1>
    <p>Phase 1 – Mobile Ready</p>
    <p style="margin-top:14px; font-size:13px; line-height:1.7">
      <strong>Left stick</strong> — Move<br>
      <strong>Right side</strong> — Look / Aim<br>
      <strong>FIRE</strong> — Shoot<br>
      <strong>RELOAD</strong> / <strong>SPRINT</strong>
    </p>
    <button id="start-btn">ENTER MISSION</button>
  `
} else {
  instructions.innerHTML = `
    <h1>SWAT CLEAR</h1>
    <p>Phase 1 – Foundation Prototype</p>
    <p style="margin-top:14px">
      <span class="key">W A S D</span> Move<br>
      <span class="key">Shift</span> Sprint<br>
      <span class="key">Mouse</span> Look<br>
      <span class="key">LMB</span> Shoot<br>
      <span class="key">R</span> Reload
    </p>
    <button id="start-btn">ENTER MISSION</button>
  `
}

document.body.appendChild(instructions)

document.getElementById('start-btn')!.addEventListener('click', () => {
  startGame()
})

function startGame() {
  state.isPlaying = true
  instructions.style.display = 'none'

  if (isMobile) {
    document.getElementById('mobile-controls')?.classList.add('visible')
  } else {
    controls.lock()
  }
}

controls.addEventListener('lock', () => {
  state.isPlaying = true
  instructions.style.display = 'none'
})

controls.addEventListener('unlock', () => {
  if (!isMobile) {
    state.isPlaying = false
    instructions.style.display = 'block'
  }
})

// ─────────────────────────────────────────────
// Game loop
// ─────────────────────────────────────────────
const clock = new THREE.Clock()
const playerHeight = 1.6
const speed = 6.5
const sprintMult = 1.55
const playerRadius = 0.35

function resolveCollisions() {
  const pos = camera.position
  for (const c of colliders) {
    // Expand collider by player radius
    const minX = c.minX - playerRadius
    const maxX = c.maxX + playerRadius
    const minZ = c.minZ - playerRadius
    const maxZ = c.maxZ + playerRadius

    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      // Push out on the axis with smallest overlap
      const overlapX = Math.min(pos.x - minX, maxX - pos.x)
      const overlapZ = Math.min(pos.z - minZ, maxZ - pos.z)

      if (overlapX < overlapZ) {
        // Push on X
        if (pos.x - minX < maxX - pos.x) {
          pos.x = minX
        } else {
          pos.x = maxX
        }
      } else {
        // Push on Z
        if (pos.z - minZ < maxZ - pos.z) {
          pos.z = minZ
        } else {
          pos.z = maxZ
        }
      }
    }
  }
}

function animate() {
  requestAnimationFrame(animate)

  const delta = Math.min(clock.getDelta(), 0.05)

  if (state.isPlaying) {
    velocity.x -= velocity.x * 8.0 * delta
    velocity.z -= velocity.z * 8.0 * delta

    if (isMobile) {
      // Joystick movement
      direction.z = -joystickVec.y
      direction.x = joystickVec.x
      direction.normalize()

      const currentSpeed = move.sprint ? speed * sprintMult : speed
      if (Math.abs(joystickVec.x) > 0.1 || Math.abs(joystickVec.y) > 0.1) {
        velocity.z -= direction.z * currentSpeed * delta
        velocity.x -= direction.x * currentSpeed * delta
      }

      // Manual move relative to camera facing
      const forward = new THREE.Vector3()
      camera.getWorldDirection(forward)
      forward.y = 0
      forward.normalize()

      const right = new THREE.Vector3()
      right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()

      camera.position.addScaledVector(forward, -velocity.z * delta * 12)
      camera.position.addScaledVector(right, -velocity.x * delta * 12)
    } else {
      // Desktop PointerLock movement
      direction.z = Number(move.forward) - Number(move.backward)
      direction.x = Number(move.right) - Number(move.left)
      direction.normalize()

      const currentSpeed = move.sprint ? speed * sprintMult : speed
      if (move.forward || move.backward) velocity.z -= direction.z * currentSpeed * delta
      if (move.left || move.right) velocity.x -= direction.x * currentSpeed * delta

      controls.moveRight(-velocity.x * delta * 12)
      controls.moveForward(-velocity.z * delta * 12)
    }

    camera.position.y = playerHeight
    resolveCollisions()

    if (state.isShooting) shoot()
  }

  renderer.render(scene, camera)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

animate()

console.log(`%c SWAT CLEAR – Phase 1 (${isMobile ? 'Mobile' : 'Desktop'}) loaded`, 'color:#4ade80;font-weight:bold')
