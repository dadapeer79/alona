// ============================================
// 3D HERO SECTION - Three.js + React Three Fiber
// Uses floating 3D cloth/fabric geometry
// ============================================
'use client';
import { useRef, useMemo, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, Torus, Sphere, MeshDistortMaterial, Environment, Stars } from '@react-three/drei';
import * as THREE from 'three';

// Animated floating torus (represents cloth ring / abstract fashion element)
function FloatingRing({ position, color, speed = 1, scale = 1 }) {
  const meshRef = useRef();
  useFrame((state) => {
    const t = state.clock.getElapsedTime() * speed;
    meshRef.current.rotation.x = Math.sin(t * 0.5) * 0.3;
    meshRef.current.rotation.y = t * 0.5;
    meshRef.current.position.y = position[1] + Math.sin(t * 0.8) * 0.3;
  });
  return (
    <mesh ref={meshRef} position={position} scale={scale} castShadow>
      <torusGeometry args={[1, 0.3, 32, 100]} />
      <meshStandardMaterial
        color={color}
        metalness={0.8}
        roughness={0.2}
        envMapIntensity={1}
      />
    </mesh>
  );
}

// Distorted sphere - main centerpiece
function CenterSphere() {
  const meshRef = useRef();
  useFrame((state) => {
    meshRef.current.rotation.x = state.clock.getElapsedTime() * 0.1;
    meshRef.current.rotation.y = state.clock.getElapsedTime() * 0.15;
  });
  return (
    <Float speed={2} rotationIntensity={0.5} floatIntensity={1}>
      <mesh ref={meshRef} scale={2.5}>
        <sphereGeometry args={[1, 128, 128]} />
        <MeshDistortMaterial
          color="#1a1a1a"
          envMapIntensity={2}
          clearcoat={1}
          clearcoatRoughness={0}
          metalness={0.8}
          roughness={0.1}
          distort={0.2}
          speed={2}
        />
      </mesh>
    </Float>
  );
}

// Particle field
function Particles({ count = 300 }) {
  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 20;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    return pos;
  }, [count]);

  const pointsRef = useRef();
  useFrame((state) => {
    pointsRef.current.rotation.y = state.clock.getElapsedTime() * 0.02;
    pointsRef.current.rotation.x = state.clock.getElapsedTime() * 0.01;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          array={positions}
          count={count}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.05}
        color="#c9a84c"
        transparent
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
}

// DNA-like helix of golden rings
function GoldenHelix() {
  const groupRef = useRef();
  useFrame((state) => {
    groupRef.current.rotation.y = state.clock.getElapsedTime() * 0.3;
  });

  const rings = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => ({
      position: [
        Math.cos((i / 12) * Math.PI * 2) * 4,
        (i - 6) * 0.6,
        Math.sin((i / 12) * Math.PI * 2) * 4
      ],
      rotation: [Math.random() * Math.PI, Math.random() * Math.PI, 0],
    }));
  }, []);

  return (
    <group ref={groupRef}>
      {rings.map((ring, i) => (
        <mesh key={i} position={ring.position} rotation={ring.rotation}>
          <torusGeometry args={[0.4, 0.06, 16, 50]} />
          <meshStandardMaterial
            color="#c9a84c"
            metalness={1}
            roughness={0}
            emissive="#c9a84c"
            emissiveIntensity={0.3}
          />
        </mesh>
      ))}
    </group>
  );
}

// Main 3D Hero Canvas
export default function HeroCanvas() {
  return (
    <Canvas
      camera={{ position: [0, 0, 10], fov: 60 }}
      style={{ position: 'absolute', inset: 0 }}
      gl={{ antialias: true, alpha: true }}
      shadows
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1.5} castShadow />
      <pointLight position={[-10, -10, -5]} intensity={0.5} color="#c9a84c" />
      <pointLight position={[10, 5, 5]} intensity={0.8} color="#ffffff" />
      <spotLight position={[0, 10, 0]} intensity={1} color="#c9a84c" angle={0.3} />

      <Suspense fallback={null}>
        {/* Stars background */}
        <Stars radius={100} depth={50} count={2000} factor={2} fade speed={0.5} />

        {/* Main elements */}
        <CenterSphere />
        <GoldenHelix />

        {/* Floating rings at various positions */}
        <FloatingRing position={[-4, 2, -2]} color="#c9a84c" speed={0.8} scale={0.8} />
        <FloatingRing position={[4, -1, -3]} color="#ffffff" speed={1.2} scale={0.6} />
        <FloatingRing position={[2, 3, -1]} color="#c9a84c" speed={0.6} scale={0.4} />
        <FloatingRing position={[-3, -2, -2]} color="#888888" speed={1.0} scale={0.7} />

        {/* Gold particles */}
        <Particles count={400} />

        {/* Environment lighting */}
        <Environment preset="night" />
      </Suspense>
    </Canvas>
  );
}
