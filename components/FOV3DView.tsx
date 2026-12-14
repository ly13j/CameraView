import React, { useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Grid, Text } from '@react-three/drei';
import * as THREE from 'three';
import { AxialDofRange, CameraParams, CalculationResults } from '../types';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { focusPlanes, observationAxialExtent, viewPlanes, volumeVertices } from '../services/frustum';
import { IndustrialCameraModel, ProjectorModel, StereoRigBar } from './CameraHardware3D';

import type { RangeReport } from '../services/workingRange';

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

  const fontSize = Math.max(0.035, Math.min(0.085, height * 0.1));

  return (
    <group position={[dist, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh geometry={planeGeo}>
        <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color={color} transparent opacity={0.6} />
      </lineSegments>
      <Text
        position={[width / 2 + fontSize * 0.8, height / 2 + labelYOffset, 0]}
        fontSize={fontSize}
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
    const boxHeight = box.max.y - box.min.y;
    const labelPos: [number, number, number] = [
      (box.min.x + box.max.x) / 2,
      box.max.y + Math.max(0.06, boxHeight * 0.12),
      (box.min.z + box.max.z) / 2
    ];
    const fontSize = Math.max(0.045, Math.min(0.11, boxHeight * 0.14));
    return { geometry, edges, labelPos, fontSize };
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
        <meshStandardMaterial color="#10b981" transparent opacity={0.22} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={overlapData.edges}>
        <lineBasicMaterial color="#10b981" opacity={0.55} transparent />
      </lineSegments>
      <Text
        position={overlapData.labelPos}
        fontSize={overlapData.fontSize}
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
  kind: 'camera' | 'projector';
  hfov: number;
  vfov: number;
  axialDof?: AxialDofRange;
  farDrawDistM: number;
  tilt: number;
  color: string;
  label: string;
  hardwareScale: number;
  labelOffset?: [number, number, number];
  showFocus?: boolean;
}

const CameraFrustum = ({
  kind,
  hfov,
  vfov,
  axialDof,
  farDrawDistM,
  tilt,
  color,
  label,
  hardwareScale,
  labelOffset,
  showFocus = true
}: CameraFrustumProps) => {
  const hRad = (hfov / 2) * (Math.PI / 180);
  const vRad = (vfov / 2) * (Math.PI / 180);
  const planeWidth = 2 * farDrawDistM * Math.tan(hRad);
  const planeHeight = 2 * farDrawDistM * Math.tan(vRad);

  const { frustumGeometry, edgesGeometry, axisGeometry } = useMemo(() => {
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

    // Subtle optical axis centerline from optical center to focus/end depth
    const axisLen = axialDof ? axialDof.focusDistance / 1000 : farDrawDistM;
    const axis = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(axisLen, 0, 0)
    ]);

    return { frustumGeometry: geo, edgesGeometry: edges, axisGeometry: axis };
  }, [planeWidth, planeHeight, farDrawDistM, axialDof]);

  useEffect(() => {
    return () => {
      frustumGeometry.dispose();
      edgesGeometry.dispose();
      axisGeometry.dispose();
    };
  }, [frustumGeometry, edgesGeometry, axisGeometry]);

  const dNearM = axialDof ? axialDof.nearLimit / 1000 : 0;
  const dFocusM = axialDof ? axialDof.focusDistance / 1000 : 0;
  const dFarM = axialDof && Number.isFinite(axialDof.farLimit) ? axialDof.farLimit / 1000 : 0;

  const defaultLabelPos: [number, number, number] = [-0.11 * hardwareScale, 0.1 * hardwareScale, 0];
  const labelPos = labelOffset ?? defaultLabelPos;
  const labelFontSize = Math.max(0.022, Math.min(0.075, 0.048 * hardwareScale));

  return (
    <group rotation={[0, (tilt * Math.PI) / 180, 0]}>
      {kind === 'camera' ? (
        <IndustrialCameraModel accentColor={color} scale={hardwareScale} />
      ) : (
        <ProjectorModel accentColor={color} scale={hardwareScale} />
      )}

      <Text
        position={labelPos}
        fontSize={labelFontSize}
        color={color}
        fontWeight="bold"
        anchorY="bottom"
        rotation={[0, -Math.PI / 2, 0]}
      >
        {label}
      </Text>

      {/* Optical axis centerline */}
      <lineSegments geometry={axisGeometry}>
        <lineBasicMaterial color={color} opacity={0.38} transparent />
      </lineSegments>

      {/* Frustum volume & wireframe */}
      <mesh geometry={frustumGeometry}>
        <meshStandardMaterial color={color} transparent opacity={0.045} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edgesGeometry}>
        <lineBasicMaterial color={color} opacity={0.22} transparent />
      </lineSegments>

      {showFocus && axialDof && (
        <>
          <DOFPlane dist={dNearM} hfov={hfov} vfov={vfov} color="#6366f1" label="NEAR" labelYOffset={-0.06} />
          <DOFPlane dist={dFocusM} hfov={hfov} vfov={vfov} color="#fbbf24" label="FOCUS" labelYOffset={0} />
          {dFarM > 0 && (
            <DOFPlane dist={dFarM} hfov={hfov} vfov={vfov} color="#94a3b8" label="FAR" labelYOffset={0.06} />
          )}
        </>
      )}
    </group>
  );
};

const ObservationPlane = ({
  depthM,
  centerZM,
  widthM,
  heightM
}: {
  depthM: number;
  centerZM: number;
  widthM: number;
  heightM: number;
}) => {
  const { planeGeo, edgesGeo } = useMemo(() => {
    const plane = new THREE.PlaneGeometry(widthM, heightM);
    const edges = new THREE.EdgesGeometry(plane);
    return { planeGeo: plane, edgesGeo: edges };
  }, [widthM, heightM]);

  useEffect(() => {
    return () => {
      planeGeo.dispose();
      edgesGeo.dispose();
    };
  }, [planeGeo, edgesGeo]);

  return (
    <group position={[depthM, 0, centerZM]} rotation={[0, Math.PI / 2, 0]}>
      <mesh geometry={planeGeo}>
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color="#22d3ee" transparent opacity={0.85} />
      </lineSegments>
    </group>
  );
};

const FOV3DView: React.FC<Props & { observation: RangeReport['observation'] }> = ({ params, results, observation }) => {
  const { field, depth } = observation;
  const baselineM = params.baseline / 1000;
  const focusM = params.focusDistance / 1000;

  // Scale hardware proportionally so left camera, center projector, and right camera
  // never collide on tight baselines while staying clearly visible at large working distances.
  const baseScale = Math.max(0.32, Math.min(1.6, focusM * 0.85));
  const hardwareScale = params.isBinocular && baselineM > 1e-4
    ? Math.max(0.06, Math.min(baseScale, (baselineM * 0.36) / 0.1))
    : baseScale;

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

  const cam1ObservationMm = params.isBinocular
    ? observationAxialExtent(depth, field, -params.baseline / 2, params.cam1Tilt)
    : depth;
  const cam2ObservationMm = params.isBinocular
    ? observationAxialExtent(depth, field, params.baseline / 2, -params.cam2Tilt)
    : depth;

  const gridY = -Math.max(0.28, 0.25 * hardwareScale + 0.15);

  return (
    <div className="bg-white p-6 rounded-xl shadow-lg border border-slate-200">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2 uppercase tracking-tighter italic">
          <i className="fas fa-vr-cardboard text-indigo-500"></i>
          {params.isBinocular ? 'Stereo Spatial Reconstruction' : 'Monocular Spatial Reconstruction'}
        </h3>
      </div>

      <div className="relative w-full aspect-video bg-slate-950 rounded-2xl overflow-hidden border border-slate-900 shadow-inner">
        <Canvas shadows gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}>
          {/* Three-point studio lighting for metallic housings and coated glass lenses */}
          <hemisphereLight args={['#dbeafe', '#0f172a', 0.9]} />
          <directionalLight position={[4, 6, 5]} intensity={1.8} color="#f8fafc" />
          <directionalLight position={[-4, 3, -4]} intensity={1.1} color="#93c5fd" />
          <pointLight position={[1.5, 1.5, 2]} intensity={0.9} color="#e0f2fe" />
          <OrbitControls makeDefault />

          <Grid
            infiniteGrid
            fadeDistance={25}
            cellColor="#1e293b"
            sectionColor="#334155"
            sectionSize={0.5}
            position={[0, gridY, 0]}
          />

          {/* Cam 1 at -Z (Left) - positive cam1Tilt rotates inward (-Y rotation) */}
          <group position={params.isBinocular ? [0, 0, -baselineM / 2] : [0, 0, 0]}>
            <CameraFrustum
              kind="camera"
              hfov={results.hfov}
              vfov={results.vfov}
              axialDof={results.cam1AxialDof}
              farDrawDistM={Math.max(cam1DrawMm, cam1ObservationMm) / 1000}
              tilt={params.isBinocular ? -params.cam1Tilt : 0}
              color="#3b82f6"
              label={params.isBinocular ? 'CAM 1' : 'CAMERA'}
              hardwareScale={hardwareScale}
              labelOffset={[-0.12 * hardwareScale, 0.095 * hardwareScale, -0.02 * hardwareScale]}
            />
          </group>

          {params.isBinocular && (
            <>
              {/* Cam 2 at +Z (Right) - positive cam2Tilt rotates inward (+Y rotation) */}
              <group position={[0, 0, baselineM / 2]}>
                <CameraFrustum
                  kind="camera"
                  hfov={results.hfov}
                  vfov={results.vfov}
                  axialDof={results.cam2AxialDof}
                  farDrawDistM={Math.max(cam2DrawMm, cam2ObservationMm) / 1000}
                  tilt={params.cam2Tilt}
                  color="#a855f7"
                  label="CAM 2"
                  hardwareScale={hardwareScale}
                  labelOffset={[-0.12 * hardwareScale, 0.095 * hardwareScale, 0.02 * hardwareScale]}
                />
              </group>
              <CameraFrustum
                kind="projector"
                hfov={params.projectorHfov}
                vfov={params.projectorVfov}
                farDrawDistM={Math.max(projectorDrawMm, depth) / 1000}
                tilt={0}
                color="#f59e0b"
                label="PROJECTOR"
                hardwareScale={hardwareScale * 0.92}
                labelOffset={[-0.09 * hardwareScale, 0.145 * hardwareScale, 0]}
                showFocus={false}
              />
              <StereoRigBar
                baselineM={baselineM}
                cam1Tilt={params.cam1Tilt}
                cam2Tilt={params.cam2Tilt}
                scale={hardwareScale}
              />
              <StereoOverlapVolume params={params} results={results} clipFarMm={overlapClipFarMm} />
            </>
          )}

          {field.width > 0 && field.height > 0 && (
            <ObservationPlane
              depthM={depth / 1000}
              centerZM={field.centerZ / 1000}
              widthM={field.width / 1000}
              heightM={field.height / 1000}
            />
          )}
          <PerspectiveCamera makeDefault position={[-1.4, 0.95, 2.1]} fov={35} />
        </Canvas>

        <div className="absolute top-4 left-4 bg-black/60 px-3 py-1.5 rounded-lg text-[10px] text-white border border-white/10 backdrop-blur-md font-mono uppercase tracking-widest">
          青色 · 观察面内接视野 {Number(depth.toFixed(1))} mm / 黄色 · 对焦 {Number(params.focusDistance.toFixed(1))} mm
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
