'use client'
// Three.js letterpressed invite card.
// Front: hero-invite-front.svg  Back: hero-invite-back.svg
// PBR maps: hero-invite-{front|back}-{normal|displacement|ambient}.png
// Matte paper stock — metalness disabled, NeutralToneMapping for accurate pink.

import { useEffect, useRef } from 'react'
import * as THREE from 'three'

// ── Texture helpers ────────────────────────────────────────────────────────────

/** Renders an SVG to a full-color sRGB CanvasTexture, letterboxed with the card pink.
 *  The SVG root must carry explicit width/height attributes, not just a viewBox:
 *  without them Firefox has no intrinsic size for the image and drawImage() squeezes
 *  the artwork into a narrow strip of the card. */
function loadSVGColor(src: string, w: number, h: number): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const imgAspect = img.naturalWidth / img.naturalHeight
      const canvasAspect = w / h
      let dw: number, dh: number, dx: number, dy: number
      if (imgAspect < canvasAspect) {
        dh = h; dw = h * imgAspect; dx = (w - dw) / 2; dy = 0
      } else {
        dw = w; dh = w / imgAspect; dx = 0; dy = (h - dh) / 2
      }
      const cvs = document.createElement('canvas')
      cvs.width = w; cvs.height = h
      const ctx = cvs.getContext('2d')!
      ctx.fillStyle = '#eac5c0'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, dx, dy, dw, dh)
      const tex = new THREE.CanvasTexture(cvs)
      tex.colorSpace = THREE.SRGBColorSpace
      resolve(tex)
    }
    img.onerror = reject
    img.src = src
  })
}

// ── Lighting constants ─────────────────────────────────────────────────────────

const INIT = {
  exposure:      1.50,
  ambientInt:    1.45,
  keyInt:        1.1,  keyX:  2.5, keyY:  4.0, keyZ:  5.0,
  rimInt:        0.52, rimX:  0,   rimY: -2.0, rimZ: -2.0,
  roughnessFace: 0.53,
  roughnessEdge: 0.86,
  normalScale:   5.5,
  aoIntensity:   0.75,
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function InviteCanvas({ onReady, triggerEntrance }: {
  onReady?: () => void
  triggerEntrance?: boolean
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const onReadyRef = useRef(onReady)
  const entranceStartedRef = useRef(false)
  const flipReadyRef = useRef(false)
  const entranceFlipActiveRef = useRef(false)
  const pausedRef = useRef(false)
  onReadyRef.current = onReady

  useEffect(() => {
    if (!triggerEntrance) return
    entranceStartedRef.current = true
    entranceFlipActiveRef.current = true
    flipReadyRef.current = true
  }, [triggerEntrance])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const CARD_W = 1.6
    const CARD_H = CARD_W * (1008 / 720)
    const CARD_D = 0.007

    // ── Renderer ────────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = INIT.exposure
    Object.assign(renderer.domElement.style, { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', display: 'block' })
    mount.appendChild(renderer.domElement)

    // ── Scene & Camera ────────────────────────────────────────────────────────────
    const scene  = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(28, mount.clientWidth / mount.clientHeight, 0.01, 100)
    camera.position.z = 6

    // ── Lighting ─────────────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0xffffff, INIT.ambientInt)
    scene.add(ambient)

    const key = new THREE.DirectionalLight(0xffffff, INIT.keyInt)
    key.position.set(INIT.keyX, INIT.keyY, INIT.keyZ)
    scene.add(key)

    const rim = new THREE.DirectionalLight(0xffffff, INIT.rimInt)
    rim.position.set(INIT.rimX, INIT.rimY, INIT.rimZ)
    scene.add(rim)

    // ── Materials ─────────────────────────────────────────────────────────────────
    const edgeMat  = new THREE.MeshStandardMaterial({ color: 0xd1b0ab, roughness: INIT.roughnessEdge, metalness: 0 })
    const frontMat = new THREE.MeshStandardMaterial({ color: 0xeac5c0, roughness: INIT.roughnessFace, metalness: 0 })
    const backMat  = new THREE.MeshStandardMaterial({ color: 0xeac5c0, roughness: INIT.roughnessFace, metalness: 0 })

    // ── Geometry ──────────────────────────────────────────────────────────────────
    const boxGeo   = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_D)
    const box      = new THREE.Mesh(boxGeo, [
      edgeMat, edgeMat, edgeMat, edgeMat,
      new THREE.MeshBasicMaterial({ visible: false }),
      backMat,
    ])

    const frontGeo = new THREE.PlaneGeometry(CARD_W, CARD_H, 32, 44)
    frontGeo.setAttribute('uv2', frontGeo.getAttribute('uv').clone())
    const frontPlane = new THREE.Mesh(frontGeo, frontMat)
    frontPlane.position.z = CARD_D / 2 + 0.0005

    const group = new THREE.Group()
    group.add(box, frontPlane)
    scene.add(group)

    // ── Load color textures from SVG ──────────────────────────────────────────────
    const TEX_W = 1440
    const TEX_H = Math.round(TEX_W * (CARD_H / CARD_W))

    let loadedCount = 0
    const onAssetLoaded = () => { if (++loadedCount === 6) onReadyRef.current?.() }

    loadSVGColor('/images/hero-invite-front.svg', TEX_W, TEX_H).then((color) => {
      frontMat.map = color; frontMat.color.set(0xffffff); frontMat.needsUpdate = true; onAssetLoaded()
    })
    loadSVGColor('/images/hero-invite-back.svg', TEX_W, TEX_H).then((color) => {
      backMat.map = color; backMat.color.set(0xffffff); backMat.needsUpdate = true; onAssetLoaded()
    })

    // ── Load PBR maps ─────────────────────────────────────────────────────────────
    const tl = new THREE.TextureLoader()
    const isMobile = window.innerWidth < 768
    const pbrSuffix = isMobile ? '-mobile.webp' : '.webp'
    const normalScale = isMobile ? 0.5 : INIT.normalScale

    tl.load(`/images/hero-invite-front-normal${pbrSuffix}`, (tex) => {
      frontMat.normalMap = tex; frontMat.normalScale = new THREE.Vector2(normalScale, normalScale); frontMat.needsUpdate = true; onAssetLoaded()
    })
    tl.load(`/images/hero-invite-front-ambient${pbrSuffix}`, (tex) => {
      frontMat.aoMap = tex; frontMat.aoMapIntensity = INIT.aoIntensity; frontMat.needsUpdate = true; onAssetLoaded()
    })
    tl.load(`/images/hero-invite-back-normal${pbrSuffix}`, (tex) => {
      backMat.normalMap = tex; backMat.normalScale = new THREE.Vector2(-normalScale, normalScale); backMat.needsUpdate = true; onAssetLoaded()
    })
    tl.load(`/images/hero-invite-back-ambient${pbrSuffix}`, (tex) => {
      backMat.aoMap = tex; backMat.aoMapIntensity = INIT.aoIntensity; backMat.needsUpdate = true; onAssetLoaded()
    })

    // ── Interaction ───────────────────────────────────────────────────────────────
    const ENTRANCE_ANGLE = (40 * Math.PI) / 180
    const st = {
      mx: 0, my: 0, lx: 0, ly: 0,
      flipTarget: ENTRANCE_ANGLE, flipCurrent: ENTRANCE_ANGLE,
      flipping: false, tiltMul: 1, scale: 1.125,
      isDragging: false, dragStartX: 0, dragStartFlip: 0, hasDragged: false,
    }

    const onMove = (e: MouseEvent) => {
      if (st.isDragging) {
        const deltaX = e.clientX - st.dragStartX
        st.hasDragged = Math.abs(deltaX) > 4
        const raw = st.dragStartFlip + deltaX * 0.008
        st.flipCurrent = Math.max(st.dragStartFlip - Math.PI, Math.min(st.dragStartFlip + Math.PI, raw))
        st.flipTarget = st.flipCurrent
        return
      }
      const r = mount.getBoundingClientRect()
      st.mx = ((e.clientX - r.left) / r.width  - 0.5) * 2
      st.my = ((e.clientY - r.top)  / r.height - 0.5) * 2
    }

    const onPointerDown = (e: PointerEvent) => {
      st.isDragging = true
      st.dragStartX = e.clientX
      st.dragStartFlip = st.flipCurrent
      st.hasDragged = false
      mount.setPointerCapture(e.pointerId)
      mount.style.cursor = 'grabbing'
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!st.isDragging) return
      st.isDragging = false
      mount.style.cursor = 'ew-resize'
      if (!st.hasDragged) {
        const r = mount.getBoundingClientRect()
        const isLeftHalf = (e.clientX - r.left) < r.width / 2
        const currentSnap = Math.round(st.flipCurrent / Math.PI) * Math.PI
        st.flipTarget = isLeftHalf ? currentSnap - Math.PI : currentSnap + Math.PI
      } else {
        st.flipTarget = Math.round(st.flipCurrent / Math.PI) * Math.PI
      }
      st.flipping = true
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (!entranceStartedRef.current) return
      e.preventDefault()
      const currentSnap = Math.round(st.flipCurrent / Math.PI) * Math.PI
      st.flipTarget = e.key === 'ArrowLeft' ? currentSnap - Math.PI : currentSnap + Math.PI
      st.flipping = true
    }

    mount.addEventListener('mousemove', onMove)
    mount.addEventListener('pointerdown', onPointerDown)
    mount.addEventListener('pointerup', onPointerUp)
    window.addEventListener('keydown', onKeyDown)

    // ── Animation ─────────────────────────────────────────────────────────────────
    // Pause rendering when the canvas is scrolled out of view
    const io = new IntersectionObserver(
      ([entry]) => { pausedRef.current = !entry.isIntersecting },
      { threshold: 0 }
    )
    io.observe(mount)

    const timer = new THREE.Timer()
    let raf: number
    let lastRender = 0

    const tick = (timestamp: number) => {
      raf = requestAnimationFrame(tick)
      if (pausedRef.current) return
      // Throttle to 30 fps when idle; full 60 fps during active interaction / entrance
      const isActive = st.isDragging || st.flipping || entranceFlipActiveRef.current || !entranceStartedRef.current
      if (!isActive && timestamp - lastRender < 1000 / 30) return
      lastRender = timestamp
      timer.update()
      const t = timer.getElapsed()

      if (entranceStartedRef.current) {
        st.scale += (1.0 - st.scale) * 0.09
        group.scale.setScalar(st.scale)
      }

      if (flipReadyRef.current) {
        flipReadyRef.current = false
        st.flipTarget = 0
        st.flipping = true
      }

      const suppressTilt = st.flipping || st.isDragging
      st.lx += ((suppressTilt ? 0 : st.mx) - st.lx) * 0.055
      st.ly += ((suppressTilt ? 0 : st.my) - st.ly) * 0.055
      const flipLerp = entranceFlipActiveRef.current ? 0.09 : 0.10
      st.flipCurrent += (st.flipTarget - st.flipCurrent) * flipLerp
      if (!st.isDragging && Math.abs(st.flipCurrent - st.flipTarget) < 0.0005) {
        st.flipCurrent = st.flipTarget
        st.flipping = false
        entranceFlipActiveRef.current = false
      }
      st.tiltMul += ((isMobile || suppressTilt ? 0 : 1) - st.tiltMul) * 0.08
      group.position.y = Math.sin(t * 0.38) * 0.025
      group.rotation.y = st.flipCurrent + st.lx * 0.165 * st.tiltMul
      group.rotation.x = -st.ly * 0.11 * st.tiltMul
      if (!isMobile && !suppressTilt && Math.abs(st.mx) < 0.02 && Math.abs(st.my) < 0.02) {
        group.rotation.y += Math.sin(t * 0.20) * 0.014
        group.rotation.x += Math.sin(t * 0.16 + 1.2) * 0.008
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)

    // ── Resize ────────────────────────────────────────────────────────────────────
    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth, h = mount.clientHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    ro.observe(mount)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      mount.removeEventListener('mousemove', onMove)
      mount.removeEventListener('pointerdown', onPointerDown)
      mount.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('keydown', onKeyDown)
      renderer.dispose()
      boxGeo.dispose(); frontGeo.dispose()
      frontMat.dispose(); backMat.dispose(); edgeMat.dispose()
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement)
    }
  }, [])

  return (
    <div
      ref={mountRef}
      style={{
        position: 'relative', width: '100%', aspectRatio: '720 / 1008', cursor: 'ew-resize',
        mixBlendMode: 'multiply',
        // Single drop-shadow follows the card's alpha channel (not a rectangle).
        // One blur pass vs the original five — 80% cheaper.
        filter: 'drop-shadow(0px 80px 100px rgba(43,13,0,0.18))',
      }}
    >
    </div>
  )
}
