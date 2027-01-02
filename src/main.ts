import * as THREE from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import './style.css'

const isMobile = ('ontouchstart' in window) || navigator.maxTouchPoints > 0

const state = {
  health: 100, ammo: 30, reserve: 90, isPlaying: false, isShooting: false,
  lastShot: 0, fireRate: 120, isDead: false, lastDamageTime: 0,
  recoilPitch: 0, recoilYaw: 0, cleared: false,
}

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1e26)
scene.fog = new THREE.Fog(0x1a1e26, 12, 45)

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(0, 1.6, 0)
const euler = new THREE.Euler(0, 0, 0, 'YXZ')
const PI_2 = Math.PI / 2

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.getElementById('app')!.appendChild(renderer.domElement)

scene.add(new THREE.AmbientLight(0x404850, 0.45))
const dirLight = new THREE.DirectionalLight(0xfff4e6, 0.7)
dirLight.position.set(8, 18, 6)
dirLight.castShadow = true
dirLight.shadow.mapSize.set(2048, 2048)
scene.add(dirLight)
scene.add(new THREE.HemisphereLight(0x8899aa, 0x222222, 0.35))

function createWall(w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.85, metalness: 0.05 })
  )
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true
  scene.add(mesh); return mesh
}

const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.9 }))
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)

const wallH = 3.2
createWall(30, wallH, 0.4, 0, wallH / 2, -15)
createWall(30, wallH, 0.4, 0, wallH / 2, 15)
createWall(0.4, wallH, 30, -15, wallH / 2, 0)
createWall(0.4, wallH, 30, 15, wallH / 2, 0)
createWall(12, wallH, 0.35, -6, wallH / 2, 0)
createWall(8, wallH, 0.35, 7, wallH / 2, -5)
createWall(0.35, wallH, 10, 2, wallH / 2, 5)

const colliders: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  { minX: -15.4, maxX: 15.4, minZ: -15.4, maxZ: -14.6 },
  { minX: -15.4, maxX: 15.4, minZ: 14.6, maxZ: 15.4 },
  { minX: -15.4, maxX: -14.6, minZ: -15.4, maxZ: 15.4 },
  { minX: 14.6, maxX: 15.4, minZ: -15.4, maxZ: 15.4 },
  { minX: -12.2, maxX: 0.2, minZ: -0.3, maxZ: 0.3 },
  { minX: 2.8, maxX: 11.2, minZ: -5.3, maxZ: -4.7 },
  { minX: 1.7, maxX: 2.3, minZ: 0, maxZ: 10 },
]

function addCrateCollider(x: number, z: number, scale = 1) {
  const s = 0.55 * scale + 0.15
  colliders.push({ minX: x - s, maxX: x + s, minZ: z - s, maxZ: z + s })
}
function createCrate(x: number, z: number, scale = 1) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.1 * scale, 1.1 * scale, 1.1 * scale),
    new THREE.MeshStandardMaterial({ color: 0x5c4a32, roughness: 0.7 })
  )
  mesh.position.set(x, 0.55 * scale, z); mesh.castShadow = true; mesh.receiveShadow = true
  scene.add(mesh); addCrateCollider(x, z, scale)
}
createCrate(-4, -3); createCrate(-5.2, -2.8, 0.8); createCrate(6, 4); createCrate(8, -7); createCrate(-8, 8)

interface Enemy {
  group: THREE.Group; body: THREE.Mesh; health: number
  state: 'idle' | 'alert' | 'shooting' | 'dead'
  lastShot: number; fireRate: number; detectRange: number; shootRange: number; accuracy: number
}
const enemies: Enemy[] = []

function createEnemy(x: number, z: number) {
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.5, 12), new THREE.MeshStandardMaterial({ color: 0x8b2e2e }))
  body.position.y = 0.75; body.castShadow = true; group.add(body)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshStandardMaterial({ color: 0xc4a484 }))
  head.position.y = 1.7; head.castShadow = true; group.add(head)
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.45), new THREE.MeshStandardMaterial({ color: 0x222222 }))
  gun.position.set(0.25, 1.1, 0.3); group.add(gun)
  group.userData.isTarget = true; group.userData.health = 100; group.userData.body = body
  enemies.push({ group, body, health: 100, state: 'idle', lastShot: 0, fireRate: 700 + Math.random() * 400, detectRange: 18, shootRange: 14, accuracy: 0.35 + Math.random() * 0.25 })
  scene.add(group)
}
createEnemy(-8, -8); createEnemy(9, 6); createEnemy(0, -10); createEnemy(10, -4); createEnemy(-6, 7); createEnemy(5, -9)
const targets = enemies.map(e => e.group)

function damagePlayer(amount: number) {
  if (state.isDead || !state.isPlaying || state.cleared) return
  const now = performance.now()
  if (now - state.lastDamageTime < 400) return
  state.health = Math.max(0, state.health - amount)
  state.lastDamageTime = now
  updateHUD()
  const flash = document.createElement('div')
  flash.style.cssText = 'position:fixed;inset:0;background:rgba(180,0,0,0.35);pointer-events:none;z-index:50;transition:opacity 0.3s;'
  document.body.appendChild(flash)
  setTimeout(() => { flash.style.opacity = '0' }, 50)
  setTimeout(() => flash.remove(), 400)
  if (state.health <= 0) { state.isDead = true; state.isPlaying = false; showDeathScreen() }
}

function showDeathScreen() {
  const death = document.createElement('div')
  death.id = 'death-screen'
  death.innerHTML = '<h1 style="color:#ff4444;margin-bottom:12px;">KIA</h1><p style="color:#ccc;margin-bottom:24px;">You were taken down.</p><button id="respawn-btn">RESPAWN</button>'
  death.style.cssText = 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.85);z-index:100;font-family:system-ui,sans-serif;text-align:center;'
  const btn = death.querySelector('#respawn-btn') as HTMLButtonElement
  btn.style.cssText = 'padding:14px 36px;background:#1a5f3a;border:none;color:white;font-size:16px;font-weight:600;border-radius:8px;cursor:pointer;'
  document.body.appendChild(death)
  btn.onclick = () => {
    death.remove(); state.health = 100; state.ammo = 30; state.reserve = 90; state.isDead = false; state.isPlaying = true
    camera.position.set(0, 1.6, 0); updateHUD(); if (!isMobile) controls.lock()
  }
}

function allEnemiesDead() {
  return enemies.length > 0 && enemies.every(e => e.state === 'dead' || e.health <= 0)
}

function checkCleared() {
  if (state.cleared || state.isDead || !state.isPlaying) return
  if (!allEnemiesDead()) return
  state.cleared = true
  state.isPlaying = false
  showClearScreen()
}

function respawnAllEnemies() {
  for (const enemy of enemies) {
    enemy.health = 100
    enemy.state = 'idle'
    enemy.lastShot = 0
    enemy.group.visible = true
    enemy.group.userData.health = 100
    const mat = enemy.body.material as THREE.MeshStandardMaterial
    if (mat && mat.emissive) mat.emissive.setHex(0x000000)
  }
}

function showClearScreen() {
  document.getElementById('clear-screen')?.remove()
  const clear = document.createElement('div')
  clear.id = 'clear-screen'
  clear.innerHTML = '<h1 style="color:#4ade80;margin-bottom:12px;">AREA CLEAR</h1><p style="color:#ccc;margin-bottom:8px;">You cleared the enemies.</p><p style="color:#888;font-size:13px;margin-bottom:24px;">(Temporary – will be replaced later)</p><button id="restart-btn">RESTART</button>'
  clear.style.cssText = 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.85);z-index:100;font-family:system-ui,sans-serif;text-align:center;'
  const btn = clear.querySelector('#restart-btn') as HTMLButtonElement
  btn.style.cssText = 'padding:14px 36px;background:#1a5f3a;border:none;color:white;font-size:16px;font-weight:600;border-radius:8px;cursor:pointer;'
  document.body.appendChild(clear)
  btn.onclick = () => {
    clear.remove()
    state.health = 100; state.ammo = 30; state.reserve = 90
    state.isDead = false; state.cleared = false; state.isPlaying = true
    state.recoilPitch = 0; state.recoilYaw = 0
    camera.position.set(0, 1.6, 0)
    respawnAllEnemies()
    updateHUD()
    if (!isMobile) controls.lock()
  }
}

function updateEnemies(_delta: number) {
  if (!state.isPlaying || state.isDead || state.cleared) return
  const playerPos = camera.position.clone(); playerPos.y = 1.0
  for (const enemy of enemies) {
    if (enemy.state === 'dead' || enemy.health <= 0) continue
    const enemyPos = enemy.group.position.clone(); enemyPos.y = 1.2
    const dist = playerPos.distanceTo(enemyPos)
    if (enemy.state === 'alert' || enemy.state === 'shooting') {
      enemy.group.rotation.y = Math.atan2(playerPos.x - enemy.group.position.x, playerPos.z - enemy.group.position.z)
    }
    if (dist > enemy.detectRange) enemy.state = 'idle'
    else if (dist > enemy.shootRange) enemy.state = 'alert'
    else enemy.state = 'shooting'
    if (enemy.state === 'shooting') {
      const now = performance.now()
      if (now - enemy.lastShot > enemy.fireRate) {
        enemy.lastShot = now
        const hitChance = Math.max(0.15, 1 - (dist / enemy.shootRange) * 0.7) * (1 - enemy.accuracy)
        if (Math.random() < hitChance) damagePlayer(12 + Math.floor(Math.random() * 8))
        const flash = new THREE.PointLight(0xffaa44, 2, 4)
        flash.position.set(0.25, 1.1, 0.55); enemy.group.add(flash)
        setTimeout(() => enemy.group.remove(flash), 50)
      }
    }
  }
}

const controls = new PointerLockControls(camera, document.body)
const velocity = new THREE.Vector3()
const direction = new THREE.Vector3()
const move = { forward: false, backward: false, left: false, right: false, sprint: false }

document.addEventListener('keydown', (e) => {
  if (!state.isPlaying && !isMobile) return
  switch (e.code) {
    case 'KeyW': move.forward = true; break; case 'KeyS': move.backward = true; break
    case 'KeyA': move.left = true; break; case 'KeyD': move.right = true; break
    case 'ShiftLeft': move.sprint = true; break; case 'KeyR': reload(); break
  }
})
document.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': move.forward = false; break; case 'KeyS': move.backward = false; break
    case 'KeyA': move.left = false; break; case 'KeyD': move.right = false; break
    case 'ShiftLeft': move.sprint = false; break
  }
})
document.addEventListener('mousedown', (e) => {
  if (!state.isPlaying || isMobile || e.button !== 0) return
  state.isShooting = true; shoot()
})
document.addEventListener('mouseup', (e) => { if (e.button === 0) state.isShooting = false })

let joystickActive = false
let joystickVec = { x: 0, y: 0 }
let lookTouchId: number | null = null
let lastLookX = 0, lastLookY = 0
const lookSensitivity = 0.0045

function setupMobileControls() {
  const container = document.createElement('div')
  container.id = 'mobile-controls'
  container.innerHTML = `<div class="joystick-zone" id="joystick-zone"><div class="joystick-base"><div class="joystick-knob" id="joystick-knob"></div></div></div><div class="look-zone" id="look-zone"></div><button class="mobile-btn" id="btn-fire">FIRE</button><button class="mobile-btn" id="btn-reload">RELOAD</button><button class="mobile-btn" id="btn-sprint">SPRINT</button>`
  document.body.appendChild(container)
  const zone = document.getElementById('joystick-zone')!
  const knob = document.getElementById('joystick-knob')!
  const lookZone = document.getElementById('look-zone')!
  const btnFire = document.getElementById('btn-fire')!
  const btnReload = document.getElementById('btn-reload')!
  const btnSprint = document.getElementById('btn-sprint')!
  const maxDist = 42
  function updateJoystick(clientX: number, clientY: number) {
    const rect = zone.getBoundingClientRect()
    let dx = clientX - (rect.left + rect.width / 2), dy = clientY - (rect.top + rect.height / 2)
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist > maxDist) { dx = (dx / dist) * maxDist; dy = (dy / dist) * maxDist }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`
    joystickVec.x = dx / maxDist; joystickVec.y = dy / maxDist
  }
  function resetJoystick() { knob.style.transform = 'translate(-50%, -50%)'; joystickVec.x = 0; joystickVec.y = 0; joystickActive = false }
  zone.addEventListener('touchstart', (e) => { e.preventDefault(); joystickActive = true; updateJoystick(e.changedTouches[0].clientX, e.changedTouches[0].clientY) }, { passive: false })
  zone.addEventListener('touchmove', (e) => { e.preventDefault(); if (joystickActive) updateJoystick(e.changedTouches[0].clientX, e.changedTouches[0].clientY) }, { passive: false })
  zone.addEventListener('touchend', (e) => { e.preventDefault(); resetJoystick() }, { passive: false })
  zone.addEventListener('touchcancel', resetJoystick)
  lookZone.addEventListener('touchstart', (e) => { e.preventDefault(); lookTouchId = e.changedTouches[0].identifier; lastLookX = e.changedTouches[0].clientX; lastLookY = e.changedTouches[0].clientY }, { passive: false })
  lookZone.addEventListener('touchmove', (e) => {
    e.preventDefault(); if (lookTouchId === null) return
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastLookX, dy = t.clientY - lastLookY
        lastLookX = t.clientX; lastLookY = t.clientY
        euler.setFromQuaternion(camera.quaternion)
        euler.y -= dx * lookSensitivity; euler.x -= dy * lookSensitivity
        euler.x = Math.max(-PI_2 + 0.1, Math.min(PI_2 - 0.1, euler.x))
        camera.quaternion.setFromEuler(euler); break
      }
    }
  }, { passive: false })
  lookZone.addEventListener('touchend', (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === lookTouchId) { lookTouchId = null; break }
  })
  const startFire = (e: Event) => { e.preventDefault(); state.isShooting = true; btnFire.classList.add('active'); shoot() }
  const stopFire = () => { state.isShooting = false; btnFire.classList.remove('active') }
  btnFire.addEventListener('touchstart', startFire, { passive: false })
  btnFire.addEventListener('touchend', stopFire); btnFire.addEventListener('touchcancel', stopFire)
  btnReload.addEventListener('touchstart', (e) => { e.preventDefault(); reload() }, { passive: false })
  btnSprint.addEventListener('touchstart', (e) => { e.preventDefault(); move.sprint = true; btnSprint.classList.add('active') }, { passive: false })
  btnSprint.addEventListener('touchend', () => { move.sprint = false; btnSprint.classList.remove('active') })
  btnSprint.addEventListener('touchcancel', () => { move.sprint = false; btnSprint.classList.remove('active') })
}
if (isMobile) setupMobileControls()

const raycaster = new THREE.Raycaster()
const hitMarker = document.createElement('div')
hitMarker.id = 'hit-marker'
document.body.appendChild(hitMarker)

const muzzleFlash = new THREE.PointLight(0xffaa44, 0, 8)
muzzleFlash.position.set(0.15, -0.12, -0.4)
camera.add(muzzleFlash)
scene.add(camera)

function applyRecoil() {
  state.recoilPitch += 0.028 + Math.random() * 0.018
  state.recoilYaw += (Math.random() - 0.5) * 0.016
}
function showMuzzleFlash() {
  muzzleFlash.intensity = 2.8 + Math.random() * 1.2
  setTimeout(() => { muzzleFlash.intensity = 0 }, 40 + Math.random() * 20)
}

function spawnImpact(point: THREE.Vector3, isEnemy: boolean) {
  const geo = new THREE.SphereGeometry(isEnemy ? 0.08 : 0.05, 6, 6)
  const mat = new THREE.MeshBasicMaterial({ color: isEnemy ? 0xff3333 : 0xffcc66, transparent: true, opacity: 1 })
  const spark = new THREE.Mesh(geo, mat)
  spark.position.copy(point)
  scene.add(spark)
  const light = new THREE.PointLight(isEnemy ? 0xff2222 : 0xffaa44, 1.5, 3)
  light.position.copy(point)
  scene.add(light)
  let t = 0
  const fade = () => {
    t += 0.08
    mat.opacity = Math.max(0, 1 - t)
    spark.scale.setScalar(1 + t * 2)
    light.intensity = Math.max(0, 1.5 - t * 2)
    if (t < 1) requestAnimationFrame(fade)
    else { scene.remove(spark); scene.remove(light); geo.dispose(); mat.dispose() }
  }
  requestAnimationFrame(fade)
}

function shoot() {
  if (state.ammo <= 0 || !state.isPlaying || state.isDead || state.cleared) return
  const now = performance.now()
  if (now - state.lastShot < state.fireRate) return
  state.lastShot = now
  state.ammo--
  updateHUD()
  applyRecoil()
  showMuzzleFlash()

  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera)

  const enemyHits = raycaster.intersectObjects(targets, true)
  if (enemyHits.length > 0) {
    let obj: THREE.Object3D | null = enemyHits[0].object
    while (obj && !obj.userData.isTarget) obj = obj.parent
    if (obj && obj.userData.isTarget && obj.userData.health > 0) {
      obj.userData.health -= 35
      showHitMarker()
      spawnImpact(enemyHits[0].point, true)
      const enemy = enemies.find(e => e.group === obj)
      if (enemy) enemy.health = obj.userData.health
      const body = obj.userData.body as THREE.Mesh
      if (body) {
        const m = body.material as THREE.MeshStandardMaterial
        m.emissive.setHex(0x440000)
        setTimeout(() => m.emissive.setHex(0x000000), 80)
      }
      if (obj.userData.health <= 0) {
        obj.visible = false
        if (enemy) enemy.state = 'dead'
        checkCleared()
      }
      return
    }
  }

  const worldHits = raycaster.intersectObjects(scene.children, true)
  for (const hit of worldHits) {
    if (!hit.object.visible) continue
    if ((hit.object as any).isLight) continue
    if (hit.object.parent === camera) continue
    spawnImpact(hit.point, false)
    break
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
  state.ammo += take; state.reserve -= take; updateHUD()
}

const hud = document.createElement('div')
hud.id = 'hud'
hud.innerHTML = '<div id="crosshair"></div><div id="ammo">30 <span style="font-size:16px;opacity:0.7">/ 90</span></div><div id="health">HP 100</div>'
document.body.appendChild(hud)

function updateHUD() {
  const ammoEl = document.getElementById('ammo')
  const healthEl = document.getElementById('health')
  if (ammoEl) ammoEl.innerHTML = `${state.ammo} <span style="font-size:16px;opacity:0.7">/ ${state.reserve}</span>`
  if (healthEl) {
    healthEl.textContent = `HP ${state.health}`
    healthEl.style.color = state.health <= 30 ? '#ff4444' : state.health <= 60 ? '#ffaa44' : '#e8e8e8'
  }
}

const instructions = document.createElement('div')
instructions.id = 'instructions'
instructions.innerHTML = isMobile
  ? '<h1>SWAT CLEAR</h1><p>Phase 2</p><p style="margin-top:14px;font-size:13px;line-height:1.7"><strong>Left stick</strong> — Move<br><strong>Right side</strong> — Look<br><strong>FIRE</strong> — Shoot<br><strong>RELOAD</strong> / <strong>SPRINT</strong></p><button id="start-btn">ENTER MISSION</button>'
  : '<h1>SWAT CLEAR</h1><p>Phase 2</p><p style="margin-top:14px"><span class="key">W A S D</span> Move<br><span class="key">Shift</span> Sprint<br><span class="key">Mouse</span> Look<br><span class="key">LMB</span> Shoot<br><span class="key">R</span> Reload</p><button id="start-btn">ENTER MISSION</button>'
document.body.appendChild(instructions)
document.getElementById('start-btn')!.addEventListener('click', () => startGame())

function startGame() {
  state.isPlaying = true; instructions.style.display = 'none'
  if (isMobile) document.getElementById('mobile-controls')?.classList.add('visible')
  else controls.lock()
}
controls.addEventListener('lock', () => { state.isPlaying = true; instructions.style.display = 'none' })
controls.addEventListener('unlock', () => { if (!isMobile) { state.isPlaying = false; instructions.style.display = 'block' } })

const clock = new THREE.Clock()
const playerHeight = 1.6, speed = 6.5, sprintMult = 1.55, playerRadius = 0.35

function resolveCollisions() {
  const pos = camera.position
  for (const c of colliders) {
    const minX = c.minX - playerRadius, maxX = c.maxX + playerRadius
    const minZ = c.minZ - playerRadius, maxZ = c.maxZ + playerRadius
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const overlapX = Math.min(pos.x - minX, maxX - pos.x)
      const overlapZ = Math.min(pos.z - minZ, maxZ - pos.z)
      if (overlapX < overlapZ) pos.x = (pos.x - minX < maxX - pos.x) ? minX : maxX
      else pos.z = (pos.z - minZ < maxZ - pos.z) ? minZ : maxZ
    }
  }
}

function animate() {
  requestAnimationFrame(animate)
  const delta = Math.min(clock.getDelta(), 0.05)
  if (state.isPlaying && !state.isDead && !state.cleared) {
    velocity.x -= velocity.x * 8.0 * delta
    velocity.z -= velocity.z * 8.0 * delta
    if (isMobile) {
      direction.z = -joystickVec.y; direction.x = joystickVec.x; direction.normalize()
      const currentSpeed = move.sprint ? speed * sprintMult : speed
      if (Math.abs(joystickVec.x) > 0.1 || Math.abs(joystickVec.y) > 0.1) {
        velocity.z -= direction.z * currentSpeed * delta
        velocity.x -= direction.x * currentSpeed * delta
      }
      const forward = new THREE.Vector3(); camera.getWorldDirection(forward); forward.y = 0; forward.normalize()
      const right = new THREE.Vector3(); right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
      camera.position.addScaledVector(forward, -velocity.z * delta * 12)
      camera.position.addScaledVector(right, -velocity.x * delta * 12)
    } else {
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
    updateEnemies(delta)
    if (state.recoilPitch !== 0 || state.recoilYaw !== 0) {
      euler.setFromQuaternion(camera.quaternion)
      euler.x -= state.recoilPitch; euler.y += state.recoilYaw
      euler.x = Math.max(-PI_2 + 0.1, Math.min(PI_2 - 0.1, euler.x))
      camera.quaternion.setFromEuler(euler)
      state.recoilPitch *= Math.max(0, 1 - 12 * delta)
      state.recoilYaw *= Math.max(0, 1 - 12 * delta)
      if (Math.abs(state.recoilPitch) < 0.0005) state.recoilPitch = 0
      if (Math.abs(state.recoilYaw) < 0.0005) state.recoilYaw = 0
    }
    if (state.isShooting) shoot()
  }
  renderer.render(scene, camera)
}

function onResize() {
  const w = window.visualViewport ? window.visualViewport.width : window.innerWidth
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight
  camera.aspect = w / Math.max(h, 1)
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
  renderer.domElement.style.width = w + 'px'
  renderer.domElement.style.height = h + 'px'
}
window.addEventListener('resize', onResize)
window.addEventListener('orientationchange', () => {
  setTimeout(onResize, 50); setTimeout(onResize, 150); setTimeout(onResize, 350); setTimeout(onResize, 600)
})
if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize)

animate()
console.log('%c SWAT CLEAR – AREA CLEAR win screen', 'color:#4ade80;font-weight:bold')
