import React from 'react';
import { RoundedBox } from '@react-three/drei';

interface HardwareModelProps {
  accentColor: string;
  scale: number;
}

/**
 * Detailed procedural industrial machine-vision camera (C-mount style).
 * Local origin (0, 0, 0) is placed at the optical center (front lens element),
 * with the camera body extending along -X and optical axis along +X.
 */
export const IndustrialCameraModel: React.FC<HardwareModelProps> = ({ accentColor, scale }) => {
  return (
    <group scale={[scale, scale, scale]}>
      {/* Main CNC-machined anodized aluminum housing */}
      <RoundedBox args={[0.145, 0.095, 0.095]} radius={0.012} smoothness={4} position={[-0.142, 0, 0]}>
        <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.32} />
      </RoundedBox>

      {/* Front machined bezel plate */}
      <RoundedBox args={[0.018, 0.098, 0.098]} radius={0.006} smoothness={3} position={[-0.072, 0, 0]}>
        <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.25} />
      </RoundedBox>

      {/* Color-coded anodized identification ring around body */}
      <RoundedBox args={[0.01, 0.099, 0.099]} radius={0.003} smoothness={2} position={[-0.088, 0, 0]}>
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={0.25}
          metalness={0.6}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Side cooling fins (left and right sides) */}
      {[-0.115, -0.14, -0.165].map((xPos, idx) => (
        <group key={idx}>
          <mesh position={[xPos, 0, 0.049]}>
            <boxGeometry args={[0.01, 0.07, 0.006]} />
            <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[xPos, 0, -0.049]}>
            <boxGeometry args={[0.01, 0.07, 0.006]} />
            <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Top heat-sink rail */}
      <RoundedBox args={[0.105, 0.01, 0.064]} radius={0.003} smoothness={2} position={[-0.145, 0.05, 0]}>
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
      </RoundedBox>

      {/* Rear panel + GigE / power connectors + glowing status LED */}
      <mesh position={[-0.218, 0, 0]}>
        <boxGeometry args={[0.01, 0.082, 0.082]} />
        <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.5} />
      </mesh>
      {/* GigE connector socket */}
      <mesh position={[-0.228, -0.012, -0.016]}>
        <boxGeometry args={[0.016, 0.028, 0.026]} />
        <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.25} />
      </mesh>
      {/* Circular Hirose I/O aviation plug */}
      <mesh position={[-0.228, -0.012, 0.02]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.011, 0.011, 0.018, 16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Status LED */}
      <mesh position={[-0.224, 0.026, 0.024]}>
        <sphereGeometry args={[0.006, 12, 12]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.6} />
      </mesh>

      {/* Bottom mounting block */}
      <RoundedBox args={[0.075, 0.018, 0.06]} radius={0.004} smoothness={2} position={[-0.135, -0.055, 0]}>
        <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
      </RoundedBox>

      {/* C-Mount machined silver flange */}
      <mesh position={[-0.058, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.036, 0.039, 0.014, 28]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
      </mesh>

      {/* Lens barrel base */}
      <mesh position={[-0.038, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.033, 0.035, 0.03, 28]} />
        <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.38} />
      </mesh>

      {/* Aperture / focus knurled grip ring */}
      <mesh position={[-0.028, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.0365, 0.0365, 0.016, 32]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.62} />
      </mesh>

      {/* Accent optical ring */}
      <mesh position={[-0.014, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.0355, 0.0355, 0.0045, 32]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={0.45}
          metalness={0.7}
          roughness={0.2}
        />
      </mesh>

      {/* Front lens hood bevel */}
      <mesh position={[-0.004, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.037, 0.034, 0.016, 32]} />
        <meshStandardMaterial color="#0f172a" metalness={0.72} roughness={0.28} />
      </mesh>

      {/* Inner dark baffle */}
      <mesh position={[0.001, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.031, 0.031, 0.005, 28]} />
        <meshStandardMaterial color="#020617" metalness={0.2} roughness={0.85} />
      </mesh>

      {/* Multi-coated curved front glass element aligned at x = 0 */}
      <mesh position={[-0.002, 0, 0]} scale={[0.28, 1, 1]}>
        <sphereGeometry args={[0.029, 24, 16]} />
        <meshPhysicalMaterial
          color="#1d4ed8"
          emissive={accentColor}
          emissiveIntensity={0.22}
          metalness={0.18}
          roughness={0.05}
          clearcoat={1}
          clearcoatRoughness={0.04}
          reflectivity={1}
          transparent
          opacity={0.88}
        />
      </mesh>
    </group>
  );
};

/**
 * Procedural DLP structured-light projector module.
 * Distinct industrial silhouette from the left/right cameras, with optical exit at (0, 0, 0).
 */
export const ProjectorModel: React.FC<HardwareModelProps> = ({ accentColor, scale }) => {
  return (
    <group scale={[scale, scale, scale]}>
      {/* Compact anodized DLP chassis */}
      <RoundedBox args={[0.13, 0.072, 0.088]} radius={0.01} smoothness={4} position={[-0.095, 0, 0]}>
        <meshStandardMaterial color="#27272a" metalness={0.74} roughness={0.3} />
      </RoundedBox>

      {/* Top finned heat-sink cap */}
      <RoundedBox args={[0.11, 0.016, 0.076]} radius={0.004} smoothness={2} position={[-0.095, 0.042, 0]}>
        <meshStandardMaterial color="#3f3f46" metalness={0.82} roughness={0.26} />
      </RoundedBox>

      {/* Amber accent stripe along top bezel */}
      <RoundedBox args={[0.012, 0.076, 0.091]} radius={0.003} smoothness={2} position={[-0.042, 0, 0]}>
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={0.45}
          metalness={0.65}
          roughness={0.25}
        />
      </RoundedBox>

      {/* Rear power & trigger port */}
      <mesh position={[-0.165, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.011, 0.011, 0.014, 16]} />
        <meshStandardMaterial color="#a1a1aa" metalness={0.88} roughness={0.2} />
      </mesh>

      {/* Projection aperture shroud */}
      <RoundedBox args={[0.03, 0.056, 0.056]} radius={0.006} smoothness={3} position={[-0.018, 0, 0]}>
        <meshStandardMaterial color="#18181b" metalness={0.7} roughness={0.32} />
      </RoundedBox>

      {/* Metallic aperture trim ring */}
      <mesh position={[-0.003, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.024, 0.025, 0.008, 28]} />
        <meshStandardMaterial color="#d4d4d8" metalness={0.92} roughness={0.18} />
      </mesh>

      {/* Glowing DLP projection lens element at x = 0 */}
      <mesh position={[-0.002, 0, 0]} scale={[0.3, 1, 1]}>
        <sphereGeometry args={[0.021, 24, 16]} />
        <meshPhysicalMaterial
          color="#fbbf24"
          emissive={accentColor}
          emissiveIntensity={0.85}
          metalness={0.1}
          roughness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.05}
        />
      </mesh>
    </group>
  );
};

interface StereoRigBarProps {
  baselineM: number;
  cam1Tilt: number;
  cam2Tilt: number;
  scale: number;
}

/**
 * CNC aluminum baseline bar connecting CAM 1, PROJECTOR, and CAM 2 into a cohesive stereo rig.
 */
export const StereoRigBar: React.FC<StereoRigBarProps> = ({ baselineM, cam1Tilt, cam2Tilt, scale }) => {
  if (baselineM <= 1e-4) return null;

  const mountLocalX = -0.135 * scale;
  const r1 = (cam1Tilt * Math.PI) / 180;
  const r2 = (cam2Tilt * Math.PI) / 180;
  // Actual world positions of each rotated camera's bottom mounting block
  const cam1MountX = mountLocalX * Math.cos(r1);
  const cam1MountZ = -baselineM / 2 + mountLocalX * Math.sin(r1);
  const cam2MountX = mountLocalX * Math.cos(r2);
  const cam2MountZ = baselineM / 2 - mountLocalX * Math.sin(r2);

  const zMin = Math.min(-baselineM / 2, cam1MountZ) - 0.045 * scale;
  const zMax = Math.max(baselineM / 2, cam2MountZ) + 0.045 * scale;
  const barLength = zMax - zMin;
  const barCenterZ = (zMin + zMax) / 2;
  const barX = Math.min(mountLocalX, cam1MountX, cam2MountX);
  const barY = -0.072 * scale;
  const barThickness = 0.02 * scale;
  const barDepth = 0.036 * scale;
  const strutHeight = 0.022 * scale;

  const mounts = [
    { x: cam1MountX, z: cam1MountZ },
    { x: cam2MountX, z: cam2MountZ }
  ];

  return (
    <group>
      {/* Main anodized baseline rail */}
      <RoundedBox
        args={[barDepth, barThickness, barLength]}
        radius={Math.min(barThickness * 0.25, 0.006)}
        smoothness={3}
        position={[barX, barY, barCenterZ]}
      >
        <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
      </RoundedBox>

      {/* End caps */}
      {[zMin, zMax].map((zPos, idx) => (
        <mesh key={idx} position={[barX, barY, zPos]}>
          <boxGeometry args={[barDepth * 1.08, barThickness * 1.12, 0.01 * scale]} />
          <meshStandardMaterial color="#1e293b" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}

      {/* Center mount collar under projector (aligned directly under projector chassis at x = -0.095*scale) */}
      <mesh position={[-0.095 * scale, -0.054 * scale, 0]}>
        <boxGeometry args={[0.044 * scale, 0.038 * scale, 0.044 * scale]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.3} />
      </mesh>
      {Math.abs(-0.095 * scale - barX) > 1e-4 && (
        <mesh position={[(-0.095 * scale + barX) / 2, barY, 0]}>
          <boxGeometry args={[Math.abs(-0.095 * scale - barX) + barDepth * 0.6, barThickness * 0.85, 0.036 * scale]} />
          <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
        </mesh>
      )}

      {/* Left & right swivel mount posts aligned with tilted camera bases */}
      {mounts.map((m, idx) => (
        <group key={idx}>
          <mesh position={[m.x, barY + strutHeight * 0.55, m.z]}>
            <cylinderGeometry args={[0.014 * scale, 0.018 * scale, strutHeight, 16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
          </mesh>
          {Math.abs(m.x - barX) > 1e-4 && (
            <mesh position={[(m.x + barX) / 2, barY, m.z]}>
              <boxGeometry args={[Math.abs(m.x - barX) + barDepth * 0.6, barThickness * 0.85, 0.028 * scale]} />
              <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};
