import React, { useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Grid, Text } from '@react-three/drei';
import * as THREE from 'three';
import { AxialDofRange, CameraParams, CalculationResults } from '../types';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { focusPlanes, viewPlanes, volumeVertices } from '../services/frustum';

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
  const width = 2 * dist * Math.tan(hRad); // Z direction width (m)
  const height = 2 * dist * Math.tan(vRad); // Y direction height (m)

  const { planeGeo, edgesGeo } = useMemo(() => {
    const plane = new THREE.PlaneGeometry(width, height);
    const edges = new THREE.EdgesGeometry(plane);
    return { planeGeo: plane, edgesGeo: edges };
  }, [width, height]);

  useEffect(() => {
    return () => {
      planeGeo.dispose();
      edgesGeo.dispose();
    };
  }, [planeGeo, edgesGeo]);

  return (
    <group position={[dist, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh geometry={planeGeo}>
        <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color={color} transparent opacity={0.6} />
      </lineSegments>
      <Text
        position={[width / 2 + 0.08, height / 2 + labelYOffset, 0]}
        fontSize={0.075}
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

interface OverlapProps extends Props {
  clipFarMm: number;
}

const StereoOverlapVolume = ({ params, results, clipFarMm }: OverlapProps) => {
  const overlapData = useMemo(() => {
    const planes = viewPlanes(params, results.hfov, results.vfov).flat();
    planes.push(...focusPlanes(params, results.cam1AxialDof, results.cam2AxialDof));
    const points = volumeVertices(planes, 0, clipFarMm);
    if (points.length < 4) return null;

    const scaled = points.map(p => p.clone().multiplyScalar(0.001));
    const geometry = new ConvexGeometry(scaled);
    const edges = new THREE.EdgesGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const labelPos: [number, number, number] = [
      (box.min.x + box.max.x) / 2,
      box.max.y + Math.max(0.08, (box.max.y - box.min.y) * 0.12),
      (box.min.z + box.max.z) / 2
    ];
    return { geometry, edges, labelPos };
  }, [params, results.hfov, results.vfov, results.cam1AxialDof, results.cam2AxialDof, clipFarMm]);

  useEffect(() => {
    return () => {
      overlapData?.geometry.dispose();
      overlapData?.edges.dispose();
    };
  }, [overlapData]);

  if (!overlapData) return null;

  return (
    <group>
      <mesh geometry={overlapData.geometry}>
        <meshStandardMaterial color="#10b981" transparent opacity={0.25} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={overlapData.edges}>
        <lineBasicMaterial color="#10b981" opacity={0.55} transparent />
      </lineSegments>
      <Text
        position={overlapData.labelPos}
        fontSize={0.1}
        color="#10b981"
        fontWeight="bold"
        anchorY="bottom"
        rotation={[0, -Math.PI / 2, 0]}
      >
        CAMERAS + PROJECTOR OVERLAP
      </Text>
    </group>
  );
};

interface CameraFrustumProps {
  hfov: number;
  vfov: number;
  axialDof?: AxialDofRange;
  farDrawDistM: number;
  tilt: number;
  color: string;
  label: string;
  showFocus?: boolean;
}

const CameraFrustum = ({
  hfov,
  vfov,
  axialDof,
  farDrawDistM,
  tilt,
  color,
  label,
  showFocus = true
}: CameraFrustumProps) => {
  const hRad = (hfov / 2) * (Math.PI / 180);
  const vRad = (vfov / 2) * (Math.PI / 180);
  const planeWidth = 2 * farDrawDistM * Math.tan(hRad);
  const planeHeight = 2 * farDrawDistM * Math.tan(vRad);

  const { frustumGeometry, edgesGeometry } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const p = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(farDrawDistM, planeHeight / 2, -planeWidth / 2),
      new THREE.Vector3(farDrawDistM, planeHeight / 2, planeWidth / 2),
      new THREE.Vector3(farDrawDistM, -planeHeight / 2, planeWidth / 2),
      new THREE.Vector3(farDrawDistM, -planeHeight / 2, -planeWidth / 2)
    ];
    const vertices = new Float32Array([
      p[0].x, p[0].y, p[0].z, p[1].x, p[1].y, p[1].z, p[2].x, p[2].y, p[2].z,
      p[0].x, p[0].y, p[0].z, p[2].x, p[2].y, p[2].z, p[3].x, p[3].y, p[3].z,
      p[0].x, p[0].y, p[0].z, p[3].x, p[3].y, p[3].z, p[4].x, p[4].y, p[4].z,
      p[0].x, p[0].y, p[0].z, p[4].x, p[4].y, p[4].z, p[1].x, p[1].y, p[1].z
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    const edges = new THREE.EdgesGeometry(geo);
    return { frustumGeometry: geo, edgesGeometry: edges };
  }, [planeWidth, planeHeight, farDrawDistM]);

  useEffect(() => {
    return () => {
      frustumGeometry.dispose();
      edgesGeometry.dispose();
    };
  }, [frustumGeometry, edgesGeometry]);

  const dNearM = axialDof ? axialDof.nearLimit / 1000 : 0;
  const dFocusM = axialDof ? axialDof.focusDistance / 1000 : 0;
  const dFarM = axialDof && Number.isFinite(axialDof.farLimit) ? axialDof.farLimit / 1000 : 0;

  return (
    <group rotation={[0, (tilt * Math.PI) / 180, 0]}>
      {/* Camera Body */}
      <mesh position={[-0.1, 0, 0]}>
        <boxGeometry args={[0.2, 0.15, 0.15]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      {/* Lens */}
      <mesh position={[0.08, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.05, 0.05, 0.1, 16]} />
        <meshStandardMaterial color="#334155" />
      </mesh>

      <Text position={[-0.1, 0.2, 0]} fontSize={0.08} color={color} fontWeight="bold" rotation={[0, -Math.PI / 2, 0]}>
        {label}
      </Text>

      <mesh geometry={frustumGeometry}>
        <meshStandardMaterial color={color} transparent opacity={0.05} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edgesGeometry}>
        <lineBasicMaterial color={color} opacity={0.22} transparent />
      </lineSegments>

      {showFocus && axialDof && (
        <>
          <DOFPlane dist={dNearM} hfov={hfov} vfov={vfov} color="#6366f1" label="NEAR" labelYOffset={-0.08} />
          <DOFPlane dist={dFocusM} hfov={hfov} vfov={vfov} color="#fbbf24" label="FOCUS" labelYOffset={0} />
          {dFarM > 0 && (
            <DOFPlane dist={dFarM} hfov={hfov} vfov={vfov} color="#94a3b8" label="FAR" labelYOffset={0.08} />
          )}
        </>
      )}
    </group>
  );
};

const FOV3DView: React.FC<Props> = ({ params, results }) => {
  const baselineM = params.baseline / 1000;

  // Unify far clipping across frusta and the stereo overlap volume when DOF extends to infinity.
  // Finite closed overlap volumes need no redundant far cut plane (volumeVertices accepts Infinity).
  const hasFiniteOverlapFar = typeof results.overlapFarDepth === 'number' && Number.isFinite(results.overlapFarDepth);
  const unboundedClipMm = 2 * Math.max(params.focusDistance, results.overlapNearDepth ?? 0);
  const overlapClipFarMm = hasFiniteOverlapFar ? Infinity : unboundedClipMm;
  const infinityClipMm = hasFiniteOverlapFar
    ? Math.max(params.focusDistance * 2, results.overlapFarDepth as number)
    : unboundedClipMm;
  const cam1Cos = Math.max(Math.cos((params.cam1Tilt * Math.PI) / 180), 0.1);
  const cam2Cos = Math.max(Math.cos((params.cam2Tilt * Math.PI) / 180), 0.1);
  const cam1DrawMm = Number.isFinite(results.cam1AxialDof.farLimit)
    ? results.cam1AxialDof.farLimit
    : (params.isBinocular ? infinityClipMm / cam1Cos : infinityClipMm);
  const cam2DrawMm = Number.isFinite(results.cam2AxialDof.farLimit)
    ? results.cam2AxialDof.farLimit
    : infinityClipMm / cam2Cos;

  const projectorDrawMm = typeof results.overlapFarDepth === 'number' && Number.isFinite(results.overlapFarDepth)
    ? Math.max(cam1DrawMm, cam2DrawMm, results.overlapFarDepth)
    : infinityClipMm;

  return (
    <div className="bg-white p-6 rounded-xl shadow-lg border border-slate-200">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2 uppercase tracking-tighter italic">
          <i className="fas fa-vr-cardboard text-indigo-500"></i>
          {params.isBinocular ? 'Stereo Spatial Reconstruction' : 'Monocular Spatial Reconstruction'}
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

          {/* Cam 1 at -Z (Left) - positive cam1Tilt rotates inward (-Y rotation) */}
          <group position={params.isBinocular ? [0, 0, -baselineM / 2] : [0, 0, 0]}>
            <CameraFrustum
              hfov={results.hfov}
              vfov={results.vfov}
              axialDof={results.cam1AxialDof}
              farDrawDistM={cam1DrawMm / 1000}
              tilt={params.isBinocular ? -params.cam1Tilt : 0}
              color="#3b82f6"
              label={params.isBinocular ? 'CAM 1 (Left)' : 'CAMERA'}
            />
          </group>

          {params.isBinocular && (
            <>
              {/* Cam 2 at +Z (Right) - positive cam2Tilt rotates inward (+Y rotation) */}
              <group position={[0, 0, baselineM / 2]}>
                <CameraFrustum
                  hfov={results.hfov}
                  vfov={results.vfov}
                  axialDof={results.cam2AxialDof}
                  farDrawDistM={cam2DrawMm / 1000}
                  tilt={params.cam2Tilt}
                  color="#a855f7"
                  label="CAM 2 (Right)"
                />
              </group>
              <CameraFrustum
                hfov={params.projectorHfov}
                vfov={params.projectorVfov}
                farDrawDistM={projectorDrawMm / 1000}
                tilt={0}
                color="#f59e0b"
                label="PROJECTOR"
                showFocus={false}
              />
              <StereoOverlapVolume params={params} results={results} clipFarMm={overlapClipFarMm} />
            </>
          )}

          <PerspectiveCamera makeDefault position={[-2.5, 2, 4.5]} fov={35} />
        </Canvas>

        <div className="absolute top-4 left-4 bg-black/60 px-3 py-1.5 rounded-lg text-[10px] text-white border border-white/10 backdrop-blur-md font-mono uppercase tracking-widest">
          3D Spatial Map (Aligned with 2D)
        </div>

        <div className="absolute bottom-4 right-4 text-[9px] text-slate-500 font-bold uppercase tracking-widest pointer-events-none bg-black/40 p-2 rounded">
          {params.isBinocular
            ? 'Z- : Left (Cam 1) | Z+ : Right (Cam 2) | X+ : Depth'
            : 'Y+ : Up | Z : Horizontal | X+ : Depth'}
        </div>
      </div>
    </div>
  );
};

export default FOV3DView;
