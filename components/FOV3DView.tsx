
import React, { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Grid, Text } from '@react-three/drei';
import * as THREE from 'three';
import { CameraParams, CalculationResults } from '../types';

interface Props {
  params: CameraParams;
  results: CalculationResults;
}

interface PlaneProps {
  dist: number;
  hfov: number;
  vfov: number;
  color: string;
  label: string;
  opacity?: number;
  labelYOffset?: number;
}

const DOFPlane = ({ dist, hfov, vfov, color, label, opacity = 0.1, labelYOffset = 0 }: PlaneProps) => {
  const hRad = (hfov / 2) * (Math.PI / 180);
  const vRad = (vfov / 2) * (Math.PI / 180);
  const width = 2 * dist * Math.tan(hRad); // Z 方向宽度
  const height = 2 * dist * Math.tan(vRad); // Y 方向高度

  return (
    <group position={[dist, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments>
        <edgesGeometry args={[new THREE.PlaneGeometry(width, height)]} />
        <lineBasicMaterial color={color} transparent opacity={0.6} />
      </lineSegments>
      <Text
        position={[width / 2 + 0.1, height / 2 + labelYOffset, 0]}
        fontSize={0.08}
        color={color}
        anchorX="left"
        anchorY="middle"
        fontWeight="bold"
      >
        {label}
      </Text>
    </group>
  );
};

const StereoOverlapVolume = ({ params, results }: Props) => {
  const { baseline, cam1Tilt, cam2Tilt } = params;
  const { hfov, vfov, nearLimit, farLimit } = results;
  
  const bM = baseline / 1000;
  const hRadHalf = (hfov / 2) * (Math.PI / 180);
  const vRadHalf = (vfov / 2) * (Math.PI / 180);
  
  const dNear = Math.max(0.1, parseFloat(nearLimit as string) / 1000);
  const dFar = farLimit === "Infinity" ? dNear + 2 : parseFloat(farLimit as string) / 1000;

  const overlapGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();

    const getOverlapEdges = (x: number) => {
      // Cam 1 现在位于 -Z (对应 2D 视图的 Top)
      // 向内转是 Right 转 -> 负向 Y 旋转
      const t1 = -cam1Tilt * (Math.PI / 180);
      const z1_min = -bM/2 + x * Math.tan(t1 - hRadHalf);
      const z1_max = -bM/2 + x * Math.tan(t1 + hRadHalf);
      
      // Cam 2 现在位于 +Z (对应 2D 视图的 Bottom)
      // 向内转是 Left 转 -> 正向 Y 旋转
      const t2 = cam2Tilt * (Math.PI / 180);
      const z2_min = bM/2 + x * Math.tan(t2 - hRadHalf);
      const z2_max = bM/2 + x * Math.tan(t2 + hRadHalf);

      // 相交部分
      const zMax = Math.min(z1_max, z2_max);
      const zMin = Math.max(z1_min, z2_min);
      const yMax = x * Math.tan(vRadHalf);
      
      return { zMin, zMax, yMax };
    };

    const near = getOverlapEdges(dNear);
    const far = getOverlapEdges(dFar);

    if (near.zMax <= near.zMin || far.zMax <= far.zMin) return new THREE.BoxGeometry(0,0,0);

    const vertices = new Float32Array([
      // Near Plane
      dNear,  near.yMax, near.zMin,
      dNear,  near.yMax, near.zMax,
      dNear, -near.yMax, near.zMax,
      dNear, -near.yMax, near.zMin,
      // Far Plane
      dFar,  far.yMax, far.zMin,
      dFar,  far.yMax, far.zMax,
      dFar, -far.yMax, far.zMax,
      dFar, -far.yMax, far.zMin,
    ]);
    
    const indices = [
      0, 1, 2, 0, 2, 3, // Near
      4, 5, 6, 4, 6, 7, // Far
      0, 1, 5, 0, 5, 4, // Top
      2, 3, 7, 2, 7, 6, // Bottom
      0, 3, 7, 0, 7, 4, // Left
      1, 2, 6, 1, 6, 5  // Right
    ];
    
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, [bM, dNear, dFar, hRadHalf, vRadHalf, cam1Tilt, cam2Tilt]);

  return (
    <group>
      <mesh geometry={overlapGeometry}>
        <meshStandardMaterial color="#10b981" transparent opacity={0.25} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments>
        <edgesGeometry args={[overlapGeometry]} />
        <lineBasicMaterial color="#10b981" opacity={0.5} transparent />
      </lineSegments>
      <Text
        position={[(dNear + dFar) / 2, 0.6, 0]}
        fontSize={0.12}
        color="#10b981"
        fontWeight="black"
        anchorY="bottom"
        rotation={[0, -Math.PI / 2, 0]}
      >
        ACTIVE STEREO OVERLAP
      </Text>
    </group>
  );
};

const CameraFrustum = ({ hfov, vfov, results, params, tilt, color, label }: any) => {
  const dist = params.focusDistance / 1000;
  const hRad = (hfov / 2) * (Math.PI / 180);
  const vRad = (vfov / 2) * (Math.PI / 180);
  const dNear = parseFloat(results.nearLimit as string) / 1000;
  const dFar = results.farLimit === "Infinity" ? 0 : parseFloat(results.farLimit as string) / 1000;
  const farDrawDist = dFar > 0 ? dFar : dist * 1.5;
  
  const planeWidth = 2 * farDrawDist * Math.tan(hRad);
  const planeHeight = 2 * farDrawDist * Math.tan(vRad);

  const frustumGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const p = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(farDrawDist, planeHeight/2, -planeWidth/2),
      new THREE.Vector3(farDrawDist, planeHeight/2, planeWidth/2),
      new THREE.Vector3(farDrawDist, -planeHeight/2, planeWidth/2),
      new THREE.Vector3(farDrawDist, -planeHeight/2, -planeWidth/2),
    ];
    const vertices = new Float32Array([
      p[0].x, p[0].y, p[0].z, p[1].x, p[1].y, p[1].z, p[2].x, p[2].y, p[2].z,
      p[0].x, p[0].y, p[0].z, p[2].x, p[2].y, p[2].z, p[3].x, p[3].y, p[3].z,
      p[0].x, p[0].y, p[0].z, p[3].x, p[3].y, p[3].z, p[4].x, p[4].y, p[4].z,
      p[0].x, p[0].y, p[0].z, p[4].x, p[4].y, p[4].z, p[1].x, p[1].y, p[1].z,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    return geo;
  }, [planeWidth, planeHeight, farDrawDist]);

  return (
    <group rotation={[0, tilt * Math.PI / 180, 0]}>
      {/* Camera Body */}
      <mesh position={[-0.1, 0, 0]}>
        <boxGeometry args={[0.2, 0.15, 0.15]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      {/* Lens */}
      <mesh position={[0.08, 0, 0]} rotation={[0, 0, -Math.PI/2]}>
        <cylinderGeometry args={[0.05, 0.05, 0.1, 16]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      
      <Text position={[-0.1, 0.2, 0]} fontSize={0.08} color={color} fontWeight="bold" rotation={[0, -Math.PI/2, 0]}>
        {label}
      </Text>

      <mesh geometry={frustumGeometry}>
        <meshStandardMaterial color={color} transparent opacity={0.05} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments>
        <edgesGeometry args={[frustumGeometry]} />
        <lineBasicMaterial color={color} opacity={0.2} transparent />
      </lineSegments>

      <DOFPlane dist={dNear} hfov={hfov} vfov={vfov} color="#6366f1" label="NEAR" labelYOffset={-0.1} />
      <DOFPlane dist={dist} hfov={hfov} vfov={vfov} color="#fbbf24" label="FOCUS" labelYOffset={0} />
      {dFar > 0 && <DOFPlane dist={dFar} hfov={hfov} vfov={vfov} color="#94a3b8" label="FAR" labelYOffset={0.1} />}
    </group>
  );
};

const FOV3DView: React.FC<Props> = ({ params, results }) => {
  const baselineM = params.baseline / 1000;

  return (
    <div className="bg-white p-6 rounded-xl shadow-lg border border-slate-200">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2 uppercase tracking-tighter italic">
          <i className="fas fa-vr-cardboard text-indigo-500"></i>
          Stereo Spatial Reconstruction
        </h3>
      </div>
      
      <div className="relative w-full aspect-video bg-slate-950 rounded-2xl overflow-hidden border border-slate-900 shadow-inner">
        <Canvas shadows gl={{ antialias: true }}>
          <ambientLight intensity={0.7} />
          <pointLight position={[5, 5, 5]} intensity={1.5} />
          <OrbitControls makeDefault />
          
          <Grid 
            infiniteGrid 
            fadeDistance={25} 
            cellColor="#1e293b" 
            sectionSize={1} 
            position={[0, -0.8, 0]} 
          />

          {/* Cam 1 现在位于 -Z (Top/Left) - 正 Tilt 向内转 (负向 Y 旋转) */}
          <group position={params.isBinocular ? [0, 0, -baselineM / 2] : [0, 0, 0]}>
            <CameraFrustum 
              hfov={results.hfov} vfov={results.vfov} results={results} 
              params={params} tilt={-params.cam1Tilt} color="#3b82f6" label="CAM 1 (Left/Top)"
            />
          </group>

          {params.isBinocular && (
            <>
              {/* Cam 2 现在位于 +Z (Bottom/Right) - 正 Tilt 向内转 (正向 Y 旋转) */}
              <group position={[0, 0, baselineM / 2]}>
                <CameraFrustum 
                  hfov={results.hfov} vfov={results.vfov} results={results} 
                  params={params} tilt={params.cam2Tilt} color="#a855f7" label="CAM 2 (Right/Bottom)"
                />
              </group>
              <StereoOverlapVolume params={params} results={results} />
            </>
          )}

          <PerspectiveCamera makeDefault position={[-2.5, 2, 4.5]} fov={35} />
        </Canvas>
        
        <div className="absolute top-4 left-4 bg-black/60 px-3 py-1.5 rounded-lg text-[10px] text-white border border-white/10 backdrop-blur-md font-mono uppercase tracking-widest">
           3D Spatial Map (Aligned with 2D)
        </div>

        <div className="absolute bottom-4 right-4 text-[9px] text-slate-500 font-bold uppercase tracking-widest pointer-events-none bg-black/40 p-2 rounded">
          Z- : Left (Cam 1) | Z+ : Right (Cam 2) | X+ : Depth
        </div>
      </div>
    </div>
  );
};

export default FOV3DView;
