'use client'

import { Canvas, useLoader } from "@react-three/fiber"
import { OrbitControls, TransformControls } from "@react-three/drei"
import { useRef, useState, useEffect, useMemo } from "react"
import type { MutableRefObject } from "react"
import * as THREE from "three"
import { STLLoader } from "three-stdlib"

type Mode = "translate" | "rotate" | "scale"

type InitialTransform = {
  position: THREE.Vector3
  rotation: THREE.Euler
  scale: THREE.Vector3
} | null

function STLPart({
  path,
  index,
  isSelected,
  isDrawing,
  isJaw,
  onSelect,
  meshRef,
  cubePositions,
  addCube,
}: any) {
  const loaded = useLoader(STLLoader, path)
  const rawGeometry = Array.isArray(loaded) ? loaded[0] : loaded

  const { geometry, offset } = useMemo(() => {
    const geo = rawGeometry.clone()
    geo.computeBoundingBox()
    const center = new THREE.Vector3()
    geo.boundingBox!.getCenter(center)
    geo.center()
    return { geometry: geo, offset: center }
  }, [rawGeometry])

  const isPointerDown = useRef(false)
  const lastPoint = useRef<THREE.Vector3 | null>(null)

  const CUBE_SIZE = 0.08
  const MIN_DISTANCE = 0.08

  const handlePointerDown = (e: any) => {
    e.stopPropagation()
    if (isDrawing) {
      isPointerDown.current = true
      const mesh = e.object as THREE.Mesh
      const localPoint = mesh.worldToLocal(e.point.clone())
      addCube(localPoint, index)
      lastPoint.current = localPoint
    } else {
      onSelect()
    }
  }

  const handlePointerUp = () => {
    isPointerDown.current = false
    lastPoint.current = null
  }

  const handlePointerMove = (e: any) => {
    if (!isDrawing || !isPointerDown.current) return
    const mesh = e.object as THREE.Mesh
    const localPoint = mesh.worldToLocal(e.point.clone())
    if (!lastPoint.current) {
      addCube(localPoint, index)
      lastPoint.current = localPoint
      return
    }
    const distance = localPoint.distanceTo(lastPoint.current)
    if (distance >= MIN_DISTANCE) {
      addCube(localPoint, index)
      lastPoint.current = localPoint
    }
  }

  const color = isDrawing
    ? "#fffffc"
    : isJaw
    ? "#f4a7b9"
    : isSelected
    ? "hotpink"
    : "#f7f7c0"

  const roughness = isJaw ? 0.4 : 0.3
  const metalness = isJaw ? 0.15 : 0.1

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      position={[offset.x * 0.5, offset.y * 0.5, offset.z * 0.5]}
      scale={[0.5, 0.5, 0.5]}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerMove={handlePointerMove}
    >
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
      />
      {cubePositions.map((pos: THREE.Vector3, i: number) => (
        <mesh key={i} position={pos}>
          <boxGeometry args={[CUBE_SIZE, CUBE_SIZE, CUBE_SIZE]} />
          <meshBasicMaterial color="red" />
        </mesh>
      ))}
    </mesh>
  )
}

export default function Home() {
  const parts = [
    "/models/Jaw.stl",
    "/models/Tooth1.stl",
    "/models/Tooth2.stl",
    "/models/Tooth3.stl",
    "/models/Tooth4.stl",
  ]

  const [selected, setSelected] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode>("translate")

  const [drawModes, setDrawModes] = useState<boolean[]>(
    new Array(parts.length).fill(false)
  )

  const [cubes, setCubes] = useState<THREE.Vector3[][]>(
    new Array(parts.length).fill(null).map(() => [])
  )

  // ✅ Cast to MutableRefObject so .current is always writable
  const refs = useRef<(THREE.Mesh | null)[]>([]) as MutableRefObject<(THREE.Mesh | null)[]>
  const initialTransforms = useRef<InitialTransform[]>([]) as MutableRefObject<InitialTransform[]>

  const resetDrawModes = () => setDrawModes(new Array(parts.length).fill(false))

  const addCube = (point: THREE.Vector3, index: number) => {
    setCubes((prev) =>
      prev.map((arr, i) => (i === index ? [...arr, point] : arr))
    )
  }

  const handlePointerMissed = () => {
    if (drawModes.includes(true)) return
    setSelected(null)
    resetDrawModes()
  }

  const handleSelect = (i: number) => {
    if (selected !== i) resetDrawModes()
    setSelected(i)
  }

  const handleSubmit = async () => {
    const data = refs.current.map((mesh, i) => {
      if (!mesh) return null
      return {
        name: parts[i],
        position: mesh.position.toArray(),
        rotation: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z],
        scale: mesh.scale.toArray(),
      }
    })

    try {
      const res = await fetch("http://localhost:8000/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meshes: data }),
      })
      const result = await res.json()
      console.log("✅ Backend response:", result)
      alert("Sent successfully 🚀")
    } catch (err) {
      console.error("❌ Error:", err)
      alert("Failed to send ❌")
    }
  }

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()

      if (key === "w") setMode("translate")
      if (key === "e") setMode("rotate")
      if (key === "r") setMode("scale")

      if (key === "d" && selected !== null) {
        setDrawModes((prev) =>
          prev.map((val, i) => (i === selected ? !val : val))
        )
      }

      if (key === "f" && selected !== null) {
        const mesh = refs.current[selected]
        const initial = initialTransforms.current[selected]
        if (mesh && initial) {
          mesh.position.copy(initial.position)
          mesh.rotation.copy(initial.rotation)
          mesh.scale.copy(initial.scale)
          setCubes((prev) =>
            prev.map((arr, i) => (i === selected ? [] : arr))
          )
        }
      }
    }

    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [selected])

  const totalCubes = cubes.flat().length
  const isAnyDrawing = drawModes.includes(true)

  return (
    <div style={{ width: "100vw", height: "100vh" }}>
      <div style={{ position: "absolute", top: 20, left: 20, color: "purple", zIndex: 1 }}>
        Mode: {mode} (W/E/R) | Draw: D [
        {selected !== null && drawModes[selected] ? "ON" : "OFF"}] | Reset: F
      </div>
      <div style={{ position: "absolute", top: 50, left: 20, color: "purple", zIndex: 1 }}>
        Total cubes: {totalCubes}
      </div>

      <button
        style={{
          position: "absolute",
          bottom: 20,
          left: 20,
          zIndex: 2,
          padding: "10px 16px",
          background: "black",
          color: "white",
          border: "none",
          cursor: "pointer",
        }}
        onClick={handleSubmit}
      >
        Submit
      </button>

      <Canvas
        camera={{ position: [0, 0, 8] }}
        onPointerMissed={handlePointerMissed}
      >
        <ambientLight intensity={0.5} />
        <directionalLight position={[5, 5, 5]} intensity={1.2} />
        <directionalLight position={[-3, 3, 3]} intensity={0.6} />

        {parts.map((path, i) => (
          <STLPart
            key={i}
            path={path}
            index={i}
            isJaw={i === 0}
            isSelected={selected === i}
            isDrawing={drawModes[i]}
            onSelect={() => handleSelect(i)}
            meshRef={(el: THREE.Mesh | null) => {
              refs.current[i] = el
              if (el && !initialTransforms.current[i]) {
                initialTransforms.current[i] = {
                  position: el.position.clone(),
                  rotation: el.rotation.clone(),
                  scale: el.scale.clone(),
                }
              }
            }}
            cubePositions={cubes[i]}
            addCube={addCube}
          />
        ))}

        {!isAnyDrawing &&
          selected !== null &&
          selected !== 0 &&
          refs.current[selected] != null && (
            <TransformControls
              object={refs.current[selected] as THREE.Mesh}
              mode={mode}
            />
          )}

        <OrbitControls enabled={!selected && !isAnyDrawing} />
      </Canvas>
    </div>
  )
}