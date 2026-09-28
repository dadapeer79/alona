// ============================================
// 3D PRODUCT VIEWER - Interactive 360° view
// ============================================
'use client';
import { useRef, useState, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment, ContactShadows, Html, PresentationControls, Stage } from '@react-three/drei';
import { motion } from 'framer-motion';

// Fallback spinning display product when no 3D model
function FallbackProduct({ imageUrl }) {
  const meshRef = useRef();

  return (
    <mesh ref={meshRef} castShadow>
      <boxGeometry args={[2, 3, 0.1]} />
      <meshStandardMaterial
        color="#1a1a1a"
        metalness={0.3}
        roughness={0.7}
      />
    </mesh>
  );
}

// Load GLB/GLTF 3D model
function ProductModel({ modelUrl }) {
  const gltf = useGLTF(modelUrl);
  return (
    <primitive
      object={gltf.scene}
      scale={1.5}
      position={[0, -1, 0]}
      castShadow
      receiveShadow
    />
  );
}

// Display cube with product image on faces (fallback)
function ProductCube({ imageUrl }) {
  const meshRef = useRef();
  const [hovered, setHovered] = useState(false);

  return (
    <PresentationControls
      global
      rotation={[0, -Math.PI / 4, 0]}
      polar={[-Math.PI / 4, Math.PI / 4]}
      azimuth={[-Math.PI / 4, Math.PI / 4]}
      config={{ mass: 2, tension: 400 }}
      snap={{ mass: 4, tension: 300 }}
    >
      <Stage environment="studio" intensity={0.6} preset="rembrandt">
        <mesh
          ref={meshRef}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
          scale={hovered ? 1.05 : 1}
        >
          <boxGeometry args={[2.5, 3.5, 0.2]} />
          <meshStandardMaterial
            color={hovered ? '#c9a84c' : '#1a1a1a'}
            metalness={0.5}
            roughness={0.3}
          />
        </mesh>
      </Stage>
    </PresentationControls>
  );
}

// Main Product Viewer Component
export default function ProductViewer3D({ modelUrl, productName, images }) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  return (
    <motion.div
      className={`relative bg-[#0f0f0f] rounded-2xl overflow-hidden border border-white/10 ${
        isFullscreen ? 'fixed inset-0 z-50' : 'h-[500px] md:h-[600px]'
      }`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
    >
      {/* Canvas */}
      <Canvas
        camera={{ position: [0, 0, 5], fov: 50 }}
        shadows
        gl={{ antialias: true }}
        style={{ width: '100%', height: '100%' }}
      >
        <ambientLight intensity={0.5} />
        <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} castShadow intensity={1} />
        <pointLight position={[-10, -10, -10]} intensity={0.5} />

        <Suspense fallback={
          <Html center>
            <div className="flex items-center gap-2 text-white/50">
              <div className="w-4 h-4 border-2 border-neon border-t-transparent rounded-full animate-spin" />
              Loading 3D...
            </div>
          </Html>
        }>
          {modelUrl ? (
            <>
              <ProductModel modelUrl={modelUrl} />
              <OrbitControls
                enablePan={false}
                enableZoom={true}
                minDistance={2}
                maxDistance={8}
                autoRotate
                autoRotateSpeed={1.5}
              />
              <Environment preset="studio" />
              <ContactShadows position={[0, -2, 0]} opacity={0.4} scale={10} blur={1.5} />
            </>
          ) : (
            <ProductCube />
          )}
        </Suspense>
      </Canvas>

      {/* Controls overlay */}
      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
        <div className="glass rounded-full px-4 py-2 text-xs text-white/60 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-neon animate-pulse" />
          Drag to rotate • Scroll to zoom
        </div>

        <button
          onClick={() => setIsFullscreen(f => !f)}
          className="glass rounded-full p-2 text-white/60 hover:text-white transition-colors"
        >
          {isFullscreen ? (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          )}
        </button>
      </div>

      {/* Product name tag */}
      <div className="absolute top-4 left-4 glass rounded-full px-3 py-1 text-xs font-medium text-neon">
        360° View
      </div>
    </motion.div>
  );
}
