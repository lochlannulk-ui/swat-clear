import * as THREE from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import './style.css'

// ─────────────────────────────────────────────
// Game state
// ─────────────────────────────────────────────
const state = {
  health: 100,
  ammo: 30,
  reserve: 90,
  isLocked: false,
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

// Soft fill from ceiling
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

// Floor
const floorGeo = new THREE.PlaneGeometry(30, 30)
const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.9 })
const floor = new THREE.Mesh(floorGeo, floorMat)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

// Outer walls of a simple rectangular building
const wallH = 3.2
createWall(30, wallH, 0.4, 0, wallH / 2, -15) // back
createWall(30, wallH, 0.4, 0, wallH / 2, 15)  // front
createWall(0.4, wallH, 30, -15, wallH / 2, 0)  // left
createWall(0.4, wallH, 30, 15, wallH / 2, 0)   // right

// Internal dividing walls (create rooms)
createWall(12, wallH, 0.35, -6, wallH / 2, 0)
createWall(8, wallH, 0.35, 7, wallH / 2, -5)
createWall(0.35, wallH, 10, 2, wallH / 2, 5)

// Doorway gaps are left open for now (Phase 2 will add doors)

// Simple crates for cover
function createCrate(x: number, z: number, scale = 1) {
  const geo = new THREE.BoxGeometry(1.1 * scale, 1.1 * scale, 1.1 * scale)
  const mat = new THREE.MeshStandardMaterial({ color: 0x5c4a32, roughness: 0.7 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(x, 0.55 * scale, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
}
createCrate(-4, -3)
createCrate(-5.2, -2.8, 0.8)
createCrate(6, 4)
createCrate(8, -7)
createCrate(-8, 8)

// ─────────────────────────────────────────────
// Dummy targets (Phase 1 placeholders for enemies)
// ─────────────────────────────────────────────
const targets: THREE.Mesh[] = []
function createTarget(x: number, z: number) {
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.4, 1.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x8b2e2e })
  )
  body.position.set(x, 0.75, z)
  body.castShadow = true
  scene.add(body)

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xc4a484 })
  )
  head.position.set(x, 1.7, z)
  head.castShadow = true
  scene.add(head)

  // Store body as hittable
  body.userData.isTarget = true
  body.userData.health = 100
  targets.push(body)
}
createTarget(-8, -8)
createTarget(9, 6)
createTarget(0, -10)
createTarget(10, -4)

// ─────────────────────────────────────────────
// Player controls
// ─────────────────────────────────────────────
const controls = new PointerLockControls(camera, document.body)

const velocity = new THREE.Vector3()
const direction = new THREE.Vector3()
const move = { forward: false, backward: false, left: false, right: false, sprint: false }

document.addEventListener('keydown', (e) => {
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

// Shooting
document.addEventListener('mousedown', (e) => {
  if (!state.isLocked || e.button !== 0) return
  state.isShooting = true
  shoot()
})
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) state.isShooting = false
})

const raycaster = new THREE.Raycaster()
const hitMarker = document.createElement('div')
hitMarker.id = 'hit-marker'
document.body.appendChild(hitMarker)

function shoot() {
  if (state.ammo <= 0) return
  const now = performance.now()
  if (now - state.lastShot < state.fireRate) return

  state.lastShot = now
  state.ammo--
  updateHUD()

  // Muzzle flash (simple)
  // TODO Phase 2: proper weapon model + particles

  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera)
  const intersects = raycaster.intersectObjects(targets, false)

  if (intersects.length > 0) {
    const hit = intersects[0].object as THREE.Mesh
    if (hit.userData.isTarget) {
      hit.userData.health -= 35
      showHitMarker()

      // Visual feedback
      const mat = hit.material as THREE.MeshStandardMaterial
      mat.emissive.setHex(0x440000)
      setTimeout(() => mat.emissive.setHex(0x000000), 80)

      if (hit.userData.health <= 0) {
        // "Kill" – drop the target
        hit.position.y = -10
        hit.visible = false
        // Also hide head if we can find it (simple approach for Phase 1)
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
// Instructions / Lock screen
// ─────────────────────────────────────────────
const instructions = document.createElement('div')
instructions.id = 'instructions'
instructions.innerHTML = `
  <h1>SWAT CLEAR</h1>
  <p>Phase 1 – Foundation Prototype</p>
  <p style="margin-top:16px">
    <span class="key">W A S D</span> Move<br>
    <span class="key">Shift</span> Sprint<br>
    <span class="key">Mouse</span> Look<br>
    <span class="key">LMB</span> Shoot<br>
    <span class="key">R</span> Reload
  </p>
  <button id="start-btn">ENTER MISSION</button>
`
document.body.appendChild(instructions)

document.getElementById('start-btn')!.addEventListener('click', () => {
  controls.lock()
})

controls.addEventListener('lock', () => {
  state.isLocked = true
  instructions.style.display = 'none'
})

controls.addEventListener('unlock', () => {
  state.isLocked = false
  instructions.style.display = 'block'
})

// ─────────────────────────────────────────────
// Game loop
// ─────────────────────────────────────────────
const clock = new THREE.Clock()
const playerHeight = 1.6
const speed = 6.5
const sprintMult = 1.55

function animate() {
  requestAnimationFrame(animate)

  const delta = Math.min(clock.getDelta(), 0.05)

  if (state.isLocked) {
    // Movement
    velocity.x -= velocity.x * 8.0 * delta
    velocity.z -= velocity.z * 8.0 * delta

    direction.z = Number(move.forward) - Number(move.backward)
    direction.x = Number(move.right) - Number(move.left)
    direction.normalize()

    const currentSpeed = move.sprint ? speed * sprintMult : speed

    if (move.forward || move.backward) velocity.z -= direction.z * currentSpeed * delta
    if (move.left || move.right) velocity.x -= direction.x * currentSpeed * delta

    controls.moveRight(-velocity.x * delta * 12)
    controls.moveForward(-velocity.z * delta * 12)

    // Keep player on floor
    camera.position.y = playerHeight

    // Continuous fire while holding
    if (state.isShooting) shoot()
  }

  renderer.render(scene, camera)
}

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

animate()

console.log('%c SWAT CLEAR – Phase 1 loaded', 'color:#4ade80;font-weight:bold')
