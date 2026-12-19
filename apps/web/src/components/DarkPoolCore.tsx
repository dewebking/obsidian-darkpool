import { useEffect, useRef } from "react";
import * as THREE from "three";

type Props = {
  pulseKey?: number;
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorld;
  uniform float uTime;
  uniform float uPulse;

  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec3 p = position;
    float wave = sin(p.x * 4.0 + uTime * 0.7) * 0.035;
    wave += cos(p.y * 5.0 - uTime * 0.55) * 0.03;
    p += normal * (wave + uPulse * 0.08);
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorld;
  uniform float uTime;
  uniform float uPulse;
  uniform vec2 uMouse;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec3 n = normalize(vNormal);
    float fresnel = pow(1.0 - abs(dot(n, vec3(0.0, 0.0, 1.0))), 2.4);
    float lattice = abs(sin((vUv.x + uMouse.x * 0.08) * 48.0)) * abs(sin((vUv.y + uTime * 0.04) * 36.0));
    lattice = smoothstep(0.72, 1.0, lattice);
    float scan = 0.5 + 0.5 * sin(vWorld.y * 8.0 - uTime * 1.4);
    vec3 obsidian = vec3(0.03, 0.03, 0.045);
    vec3 violet = vec3(0.486, 0.361, 1.0);
    vec3 emerald = vec3(0.063, 0.725, 0.506);
    vec3 color = mix(obsidian, violet, fresnel * 0.85);
    color += lattice * violet * 0.35;
    color += scan * emerald * 0.08;
    color += uPulse * emerald * 0.25;
    float grain = hash(vUv * 180.0 + uTime) * 0.04;
    gl_FragColor = vec4(color + grain, 0.92);
  }
`;

const bgVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const bgFragment = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uScroll;

  float noise(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = uv - 0.5 - uMouse * 0.04;
    float r = length(p);
    float horizon = smoothstep(0.42, 0.0, r);
    float rings = sin((r * 28.0 - uTime * 0.35) + uScroll * 4.0) * 0.5 + 0.5;
    rings *= smoothstep(0.55, 0.08, r);
    vec3 col = vec3(0.02, 0.02, 0.028);
    col += horizon * vec3(0.12, 0.08, 0.28);
    col += rings * vec3(0.18, 0.12, 0.42) * 0.18;
    col += noise(uv * 90.0 + uTime) * 0.015;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function DarkPoolCore({ pulseKey = 0 }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef(0);

  useEffect(() => {
    pulseRef.current = 1;
  }, [pulseKey]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.15, 4.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    renderer.setClearColor(0x050507, 0);
    mount.appendChild(renderer.domElement);

    const bgMat = new THREE.ShaderMaterial({
      vertexShader: bgVertex,
      fragmentShader: bgFragment,
      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2() },
        uScroll: { value: 0 },
      },
      depthWrite: false,
    });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    const bgScene = new THREE.Scene();
    const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    bgScene.add(bg);

    const uniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uMouse: { value: new THREE.Vector2() },
    };
    const core = new THREE.Mesh(
      new THREE.TorusKnotGeometry(1.05, 0.28, 220, 28),
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms,
        transparent: true,
      }),
    );
    scene.add(core);

    const lattice = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.85, 1)),
      new THREE.LineBasicMaterial({ color: 0x7c5cff, transparent: true, opacity: 0.18 }),
    );
    scene.add(lattice);

    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 1.6 + Math.random() * 1.8;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(p) * Math.cos(t);
      positions[i * 3 + 1] = r * Math.sin(p) * Math.sin(t);
      positions[i * 3 + 2] = r * Math.cos(p);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xcfc6ff,
        size: 0.018,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    scene.add(points);

    const mouse = new THREE.Vector2();
    const target = new THREE.Vector2();
    const onMove = (e: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      target.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      target.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove);

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame += 1;
      const t = reduced ? 0 : frame * 0.016;
      mouse.lerp(target, 0.06);
      uniforms.uTime.value = t;
      uniforms.uMouse.value.copy(mouse);
      bgMat.uniforms.uTime.value = t;
      bgMat.uniforms.uMouse.value.copy(mouse);
      bgMat.uniforms.uScroll.value = window.scrollY / Math.max(window.innerHeight, 1);
      pulseRef.current *= 0.94;
      uniforms.uPulse.value = pulseRef.current;

      core.rotation.y = t * 0.18 + mouse.x * 0.25;
      core.rotation.x = 0.35 + mouse.y * 0.18;
      lattice.rotation.y = -t * 0.08;
      lattice.rotation.x = t * 0.04;
      points.rotation.y = t * 0.05 + pulseRef.current * 0.4;
      camera.position.x = mouse.x * 0.25;
      camera.position.y = 0.15 + mouse.y * 0.12;

      renderer.autoClear = false;
      renderer.clear();
      renderer.render(bgScene, bgCam);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      core.geometry.dispose();
      (core.material as THREE.Material).dispose();
      lattice.geometry.dispose();
      (lattice.material as THREE.Material).dispose();
      pGeo.dispose();
      (points.material as THREE.Material).dispose();
      bg.geometry.dispose();
      bgMat.dispose();
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0" aria-hidden="true" data-testid="dark-pool-core" />;
}
