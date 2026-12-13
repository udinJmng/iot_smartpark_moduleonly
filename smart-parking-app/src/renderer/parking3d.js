import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const COLOR_MAP = {
  cyan: '#40e5ff',
  biru: '#3b82f6',
  merah: '#e22631',
  putih: '#f4f4f4',
  hitam: '#1e2024',
  kuning: '#f7c600',
  hijau: '#57c98a',
  abu: '#6b7280',
  silver: '#cbd5e1',
  oranye: '#f08c2e',
  coklat: '#b07d4f',
  cokelat: '#b07d4f',
  kardus: '#b07d4f',
  krem: '#e7d3b0',
  ungu: '#a855f7',
  pink: '#ec4899'
}

export function resolveCarColorHex(colorInput) {
  if (!colorInput) return '#40e5ff'
  const clean = String(colorInput).trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean
  for (const [key, hex] of Object.entries(COLOR_MAP)) {
    const pattern = new RegExp(`\\b${key}\\b`, 'i')
    if (pattern.test(clean)) return hex
  }
  return '#40e5ff'
}

export function resolveCarColorLabel(textInput) {
  if (!textInput) return 'Cyan'
  const clean = String(textInput).trim().toLowerCase()
  for (const key of Object.keys(COLOR_MAP)) {
    const pattern = new RegExp(`\\b${key}\\b`, 'i')
    if (pattern.test(clean)) {
      return key.charAt(0).toUpperCase() + key.slice(1)
    }
  }
  return 'Cyan'
}

function createPlateTexture(plateText) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 144
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#fefefe'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = '#0c0c0c'
  ctx.lineWidth = 8
  ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12)

  const label = (plateText && plateText !== '-' ? plateText : 'B 2026 NP').toUpperCase().slice(0, 14)
  ctx.fillStyle = '#0c0c0c'
  ctx.font = 'bold 64px "JetBrains Mono", Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function createSlotStencilTexture(slotId, color = 'rgba(254, 254, 254, 0.32)') {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = color
  ctx.font = '800 76px "Barlow Condensed", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(slotId || 'A1', canvas.width / 2, canvas.height / 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createParking3DScene(containerEl) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0c0c0c')
  scene.fog = new THREE.Fog('#0c0c0c', 12, 26)

  const width = Math.max(containerEl.clientWidth, 320)
  const height = Math.max(containerEl.clientHeight, 240)

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60)
  camera.position.set(4.2, 3.3, 5.1)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  containerEl.innerHTML = ''
  containerEl.appendChild(renderer.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.target.set(0, 0.45, 0.15)
  controls.minDistance = 2.6
  controls.maxDistance = 12
  controls.maxPolarAngle = Math.PI / 2 - 0.06

  // Studio Lights
  const ambient = new THREE.AmbientLight('#ffffff', 0.65)
  scene.add(ambient)

  const keyLight = new THREE.DirectionalLight('#ffffff', 1.4)
  keyLight.position.set(5, 8, 6)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.near = 1
  keyLight.shadow.camera.far = 22
  keyLight.shadow.camera.left = -5
  keyLight.shadow.camera.right = 5
  keyLight.shadow.camera.top = 5
  keyLight.shadow.camera.bottom = -5
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight('#40e5ff', 0.6)
  rimLight.position.set(-5, 4, -5)
  scene.add(rimLight)

  // Ground & Subtle Grid
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#131519',
    roughness: 0.92,
    metalness: 0.05
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  const grid = new THREE.GridHelper(18, 24, '#24272c', '#1a1d21')
  grid.position.y = 0.004
  scene.add(grid)

  // Parking Bays: T-shaped painted stall lines ala parkiran nyata (slot utama A1 + slot sebelah)
  const lineMat = new THREE.MeshBasicMaterial({ color: '#f4f4f4' })
  const outerLineMat = new THREE.MeshBasicMaterial({ color: 'rgba(244, 244, 244, 0.65)', transparent: true })
  const lineGroup = new THREE.Group()

  const addStallDivider = (xPos, mat) => {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 4.4), mat)
    stem.position.set(xPos, 0.008, 0.2)
    const tCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.012, 0.11), mat)
    tCap.position.set(xPos, 0.008, 2.4)
    lineGroup.add(stem, tCap)
  }

  addStallDivider(-1.35, lineMat)
  addStallDivider(1.35, lineMat)
  addStallDivider(-4.05, outerLineMat)
  addStallDivider(4.05, outerLineMat)

  const backLine = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.012, 0.1), outerLineMat)
  backLine.position.set(0, 0.008, -2.0)
  lineGroup.add(backLine)
  scene.add(lineGroup)

  // Ground Stencil "A1" & Yellow "P" pada slot sebelah
  const stencilMat = new THREE.MeshBasicMaterial({
    map: createSlotStencilTexture('A1'),
    transparent: true
  })
  const stencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), stencilMat)
  stencilMesh.rotation.x = -Math.PI / 2
  stencilMesh.position.set(0, 0.01, 1.85)
  scene.add(stencilMesh)

  const pStencilMat = new THREE.MeshBasicMaterial({
    map: createSlotStencilTexture('P', '#f7c600'),
    transparent: true
  })
  const pStencilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.65), pStencilMat)
  pStencilMesh.rotation.x = -Math.PI / 2
  pStencilMesh.position.set(-2.7, 0.01, 1.35)
  scene.add(pStencilMesh)

  // Wheel Stopper
  const stopper = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.12, 0.18),
    new THREE.MeshStandardMaterial({ color: '#2c3035', roughness: 0.7 })
  )
  stopper.position.set(0, 0.06, -1.55)
  stopper.castShadow = true
  stopper.receiveShadow = true
  scene.add(stopper)

  // HC-SR04 Ultrasonic Sensor Post at Back (-2.15)
  const sensorGroup = new THREE.Group()
  sensorGroup.position.set(0, 0, -2.18)

  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.65, 0.12),
    new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.5 })
  )
  post.position.y = 0.325
  post.castShadow = true

  const pcb = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.22, 0.05),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 })
  )
  pcb.position.set(0, 0.56, 0.06)

  const eyeGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.08, 20)
  eyeGeo.rotateX(Math.PI / 2)
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', metalness: 0.7, roughness: 0.25 })
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat)
  eyeLeft.position.set(-0.11, 0.56, 0.1)
  const eyeRight = new THREE.Mesh(eyeGeo, eyeMat)
  eyeRight.position.set(0.11, 0.56, 0.1)

  // Ultrasonic beam cone
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#40e5ff',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide
  })
  const beamGeo = new THREE.ConeGeometry(0.45, 1.4, 24, 1, true)
  beamGeo.rotateX(-Math.PI / 2)
  const beamMesh = new THREE.Mesh(beamGeo, beamMat)
  beamMesh.position.set(0, 0.56, 0.85)

  sensorGroup.add(post, pcb, eyeLeft, eyeRight, beamMesh)
  scene.add(sensorGroup)

  // ---------- 3D Stylized Car ----------
  const carGroup = new THREE.Group()

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#40e5ff'),
    metalness: 0.45,
    roughness: 0.28
  })
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0d1117',
    metalness: 0.8,
    roughness: 0.15
  })
  const wheelMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.85
  })
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#e4e4e5',
    metalness: 0.75,
    roughness: 0.25
  })
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 0.4
  })
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fefefe',
    emissive: new THREE.Color('#fefefe'),
    emissiveIntensity: 0.85
  })

  // Lower Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.54, 3.6), bodyMat)
  chassis.position.y = 0.48
  chassis.castShadow = true
  chassis.receiveShadow = true
  carGroup.add(chassis)

  // Cabin / Roof
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 1.95), bodyMat)
  cabin.position.set(0, 0.96, -0.1)
  cabin.castShadow = true
  carGroup.add(cabin)

  // Windshields & Side Glass Strip
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.06), glassMat)
  frontGlass.position.set(0, 0.95, 0.88)
  frontGlass.rotation.x = -0.22
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.32, 0.06), glassMat)
  rearGlass.position.set(0, 0.95, -1.07)
  rearGlass.rotation.x = 0.22
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.55), glassMat)
  sideGlass.position.set(0, 0.96, -0.1)
  carGroup.add(frontGlass, rearGlass, sideGlass)

  // Headlights & Taillights
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.06), headlightMat)
  headL.position.set(-0.58, 0.52, 1.8)
  const headR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.06), headlightMat)
  headR.position.set(0.58, 0.52, 1.8)
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.06), taillightMat)
  tailL.position.set(-0.58, 0.54, -1.8)
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.06), taillightMat)
  tailR.position.set(0.58, 0.54, -1.8)
  carGroup.add(headL, headR, tailL, tailR)

  // 4 Wheels + Alloy Rims
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 24)
  wheelGeo.rotateZ(Math.PI / 2)
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.25, 16)
  rimGeo.rotateZ(Math.PI / 2)

  const wheelCoords = [
    [-0.86, 0.32, 1.1],
    [0.86, 0.32, 1.1],
    [-0.86, 0.32, -1.1],
    [0.86, 0.32, -1.1]
  ]
  wheelCoords.forEach(([x, y, z]) => {
    const tire = new THREE.Mesh(wheelGeo, wheelMat)
    tire.position.set(x, y, z)
    tire.castShadow = true
    const rim = new THREE.Mesh(rimGeo, rimMat)
    rim.position.set(x, y, z)
    carGroup.add(tire, rim)
  })

  // Front & Rear License Plates
  let currentPlateText = 'B 2026 NP'
  let plateTexture = createPlateTexture(currentPlateText)
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTexture })

  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.19), plateMat)
  frontPlate.position.set(0, 0.37, 1.81)
  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.19), plateMat)
  rearPlate.position.set(0, 0.39, -1.81)
  rearPlate.rotation.y = Math.PI
  carGroup.add(frontPlate, rearPlate)

  carGroup.position.set(0, 0, 0.15)
  scene.add(carGroup)

  // Animation Targets
  const state = {
    occupied: false,
    distanceCm: 42,
    isTilted: false,
    tiltDeg: 0,
    targetColor: new THREE.Color('#40e5ff'),
    targetZ: 5.5,
    targetX: 0,
    targetRotY: 0
  }

  function applyTargets() {
    if (state.occupied) {
      state.targetZ = 0.25
    } else if (state.distanceCm > 0 && state.distanceCm <= 35) {
      // Gerakan mendekat/menjauh proporsional terhadap sensor
      const ratio = Math.min(Math.max((state.distanceCm - 10) / 25, 0), 1)
      state.targetZ = 0.25 + ratio * 4.8
    } else {
      state.targetZ = 6.2
    }

    const activeTilt = state.tiltDeg !== 0 ? state.tiltDeg : state.isTilted ? 18 : 0
    state.targetRotY = THREE.MathUtils.degToRad(activeTilt)
    // Geser dikit ke samping saat miring biar ban kelihatan menginjak garis
    state.targetX = Math.abs(activeTilt) > 4 ? (activeTilt > 0 ? 0.38 : -0.38) : 0

    const tiltedWarning = state.isTilted || Math.abs(activeTilt) >= 8
    lineMat.color.set(tiltedWarning ? '#e22631' : state.occupied ? '#57c98a' : '#f4f4f4')
    taillightMat.emissiveIntensity = state.occupied ? 1.8 : 0.35
    beamMat.color.set(state.occupied ? '#e22631' : '#40e5ff')
  }

  applyTargets()

  function setState(patch = {}) {
    if (typeof patch.occupied === 'boolean') state.occupied = patch.occupied
    if (typeof patch.distanceCm === 'number' && !Number.isNaN(patch.distanceCm)) {
      state.distanceCm = patch.distanceCm
    }
    if (typeof patch.isTilted === 'boolean') state.isTilted = patch.isTilted
    if (typeof patch.tiltDeg === 'number' && !Number.isNaN(patch.tiltDeg)) {
      state.tiltDeg = patch.tiltDeg
    }
    if (patch.colorHex) {
      state.targetColor.set(resolveCarColorHex(patch.colorHex))
    }
    if (typeof patch.plateNumber === 'string') {
      const nextPlate = patch.plateNumber.trim() || 'B 2026 NP'
      if (nextPlate !== currentPlateText) {
        currentPlateText = nextPlate
        const nextTex = createPlateTexture(nextPlate)
        plateMat.map = nextTex
        plateMat.needsUpdate = true
        plateTexture.dispose()
        plateTexture = nextTex
      }
    }
    if (typeof patch.slotId === 'string' && patch.slotId.trim()) {
      stencilMat.map.dispose()
      stencilMat.map = createSlotStencilTexture(patch.slotId.trim())
      stencilMat.needsUpdate = true
    }

    applyTargets()
  }

  function setCameraPreset(preset) {
    if (preset === 'top') {
      camera.position.set(0.01, 7.2, 0.35)
      controls.target.set(0, 0, 0.15)
    } else if (preset === 'plate') {
      camera.position.set(0.35, 1.05, 4.6)
      controls.target.set(0, 0.45, 0.8)
    } else {
      camera.position.set(4.2, 3.3, 5.1)
      controls.target.set(0, 0.45, 0.15)
    }
    controls.update()
  }

  function captureFrame640x480() {
    renderer.render(scene, camera)
    const srcCanvas = renderer.domElement
    const outCanvas = document.createElement('canvas')
    outCanvas.width = 640
    outCanvas.height = 480
    const ctx = outCanvas.getContext('2d')

    const sw0 = srcCanvas.width
    const sh0 = srcCanvas.height
    const targetRatio = 640 / 480
    const srcRatio = sw0 / sh0

    let sx = 0
    let sy = 0
    let sw = sw0
    let sh = sh0
    if (srcRatio > targetRatio) {
      sw = sh0 * targetRatio
      sx = (sw0 - sw) / 2
    } else if (srcRatio < targetRatio) {
      sh = sw0 / targetRatio
      sy = (sh0 - sh) / 2
    }

    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, 640, 480)
    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.9)
    const base64 = dataUrl.split(',')[1]
    return new Promise((resolve) => {
      outCanvas.toBlob((blob) => resolve({ dataUrl, base64, blob }), 'image/jpeg', 0.9)
    })
  }

  const resizeObserver = new ResizeObserver(() => {
    const w = containerEl.clientWidth
    const h = containerEl.clientHeight
    if (w > 0 && h > 0) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
  })
  resizeObserver.observe(containerEl)

  let rafId = 0
  const clock = new THREE.Clock()

  function animate() {
    rafId = requestAnimationFrame(animate)
    const t = clock.getElapsedTime()

    carGroup.position.z += (state.targetZ - carGroup.position.z) * 0.12
    carGroup.position.x += (state.targetX - carGroup.position.x) * 0.12
    carGroup.rotation.y += (state.targetRotY - carGroup.rotation.y) * 0.12
    bodyMat.color.lerp(state.targetColor, 0.12)

    // Subtle ultrasonic pulse
    beamMat.opacity = state.occupied ? 0.24 : 0.1 + Math.sin(t * 4) * 0.06

    controls.update()
    renderer.render(scene, camera)
  }
  animate()

  return {
    setState,
    setCameraPreset,
    captureFrame640x480,
    destroy() {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      controls.dispose()
      renderer.dispose()
    }
  }
}
