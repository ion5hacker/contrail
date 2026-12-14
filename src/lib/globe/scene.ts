// 3D-глобус на globe.gl (three.js). Загружается отдельным lazy-чанком.
// Один экземпляр на всё приложение: при уходе с экрана рендер ставится на паузу и холст
// отцепляется от DOM, при возврате — подключается снова без пересоздания сцены.
import Globe, { type GlobeInstance } from "globe.gl";
import {
  AmbientLight,
  BufferGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  type MeshPhongMaterial,
  Object3D,
  type PerspectiveCamera,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
} from "three";
import {
  type ColorBy,
  colorOf,
  type GlobePoint,
  type GlobeRoute,
  type GlobeStyle,
  HOME_COLOR,
  type Mode,
} from "../globeData";
import { LAND_MASK, LAND_STEP } from "./land";
import { landDots } from "./landDots";

export type Look = { style: GlobeStyle; mode: Mode; reduced: boolean };
export type SceneData = {
  routes: GlobeRoute[];
  points: GlobePoint[];
  by: ColorBy;
  /** Проигрывание: показаны маршруты с firstPlay < play; undefined — все. */
  play?: number;
};
export type Tap =
  | { kind: "route"; route: GlobeRoute }
  | { kind: "point"; point: GlobePoint }
  | { kind: "globe"; lat: number; lng: number }
  | { kind: "none" };

const NIGHT_URL = `${import.meta.env.BASE_URL}globe/earth-night.jpg`;
const FOV = 50;

/** Цвета сцены. «night» — всегда тёмная. */
const PALETTE = {
  dark: {
    globe: "#0a1330",
    dots: "#3a4f86",
    atmosphere: "#4d8dff",
    point: "#e8edf8",
    label: "rgba(220,230,250,0.9)",
  },
  light: {
    globe: "#e9e1d2",
    dots: "#b7a98d",
    atmosphere: "#8fb3e8",
    point: "#151b2e",
    label: "rgba(21,27,46,0.85)",
  },
} as const;

type ArcObj = { route: GlobeRoute; comet: boolean };

const rgba = (hex: string, a: number) => {
  const c = new Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
};
const mix = (hex: string, to: string, t: number) =>
  `#${new Color(hex).lerp(new Color(to), t).getHexString()}`;
/** Детерминированная «случайность» по строке: 0…1. */
const hash01 = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
};

/** Высота камеры (в радиусах), при которой глобус занимает fill ширины экрана. */
export function fitAltitude(aspect: number, fill = 0.9): number {
  const halfV = (FOV / 2) * (Math.PI / 180);
  const halfH = Math.atan(Math.tan(halfV) * Math.min(1, aspect));
  const theta = Math.atan(Math.tan(halfH) * fill);
  return 1 / Math.sin(theta) - 1;
}

export type GlobeController = ReturnType<typeof createController>;
let single: GlobeController | undefined;
export function getGlobe(): GlobeController {
  single ??= createController();
  return single;
}

function createController() {
  const el = document.createElement("div");
  el.className = "globe-canvas";
  const dpr = window.devicePixelRatio || 1;
  const globe: GlobeInstance = new Globe(el, {
    // на ретине сглаживание почти не видно, а стоит дорого
    rendererConfig: { antialias: dpr < 2, alpha: true, powerPreference: "high-performance" },
    waitForGlobeReady: true,
    animateIn: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  // ретина ×3 рисуется в ×2: разница не видна, а пикселей вдвое меньше
  globe.renderer().setPixelRatio(Math.min(2, dpr));
  const R = globe.getGlobeRadius();
  const camera = globe.camera() as PerspectiveCamera;
  const controls = globe.controls();
  const scene = globe.scene();

  globe
    .backgroundColor("rgba(0,0,0,0)")
    .showGraticules(false)
    .lights([new AmbientLight(0xffffff, 0.75 * Math.PI)]);
  // Направленный свет привязан к камере: глобус всегда освещён сверху-слева.
  const sun = new DirectionalLight(0xffffff, 0.45 * Math.PI);
  sun.position.set(-1, 1, 1);
  camera.add(sun);
  scene.add(camera);
  controls.minDistance = R * 1.25;
  controls.maxDistance = R * 7;
  controls.autoRotateSpeed = 0.45;

  // ===== точечные континенты: один InstancedMesh из шестиугольников =====
  const coords = landDots(LAND_STEP, LAND_MASK);
  const count = coords.length / 2;
  const dotR = ((LAND_STEP * Math.PI) / 180) * R * 0.32;
  const dotMat = new MeshBasicMaterial({ color: PALETTE.dark.dots });
  const dots = new InstancedMesh(new CircleGeometry(dotR, 6), dotMat, count);
  const tmp = new Object3D();
  for (let i = 0; i < count; i++) {
    const p = globe.getCoords(coords[2 * i] ?? 0, coords[2 * i + 1] ?? 0, 0.0015);
    tmp.position.set(p.x, p.y, p.z);
    tmp.lookAt(p.x * 2, p.y * 2, p.z * 2);
    tmp.updateMatrix();
    dots.setMatrixAt(i, tmp.matrix);
  }
  dots.instanceMatrix.needsUpdate = true;
  scene.add(dots);

  // ===== звёзды =====
  const starGeo = new BufferGeometry();
  const sp: number[] = [];
  const sc: number[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 1400; i++) {
    const u = rnd() * 2 - 1;
    const t = rnd() * Math.PI * 2;
    const r = R * (25 + rnd() * 10);
    const s = Math.sqrt(1 - u * u);
    sp.push(r * s * Math.cos(t), r * u, r * s * Math.sin(t));
    const b = 0.35 + rnd() * 0.65;
    sc.push(b, b, b * (0.9 + rnd() * 0.1));
  }
  starGeo.setAttribute("position", new Float32BufferAttribute(sp, 3));
  starGeo.setAttribute("color", new Float32BufferAttribute(sc, 3));
  const stars = new Points(
    starGeo,
    new PointsMaterial({
      size: 1.6,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
    }),
  );
  scene.add(stars);

  let ready = false;
  const readyCbs: (() => void)[] = [];
  globe.onGlobeReady(() => {
    ready = true;
    for (const f of readyCbs.splice(0)) f();
  });

  let nightTex: import("three").Texture | undefined;
  let look: Look = { style: "dots", mode: "dark", reduced: false };
  let data: SceneData = { routes: [], points: [], by: "year" };
  const arcCache = new WeakMap<GlobeRoute, { base: ArcObj; comet: ArcObj }>();
  let tapCb: (t: Tap) => void = () => {};
  let host: HTMLElement | undefined;
  let ro: ResizeObserver | undefined;
  let resumeTimer = 0;
  let interacting = false;
  let playing = false;

  const mode = () => (look.style === "night" ? "dark" : look.mode);
  const autoRotate = () => {
    controls.autoRotate = !look.reduced && !playing && !interacting;
  };
  controls.addEventListener("start", () => {
    interacting = true;
    clearTimeout(resumeTimer);
    autoRotate();
  });
  controls.addEventListener("end", () => {
    clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(() => {
      interacting = false;
      autoRotate();
    }, 5000);
  });

  const onVisibility = () => {
    if (!host) return;
    if (document.hidden) globe.pauseAnimation();
    else globe.resumeAnimation();
  };
  document.addEventListener("visibilitychange", onVisibility);

  // ===== слои =====
  const strokeOf = (r: GlobeRoute) => Math.min(1, 0.55 + 0.15 * Math.log2(r.flights.length));
  globe
    .arcStartLat((d) => (d as ArcObj).route.a.lat)
    .arcStartLng((d) => (d as ArcObj).route.a.lng)
    .arcEndLat((d) => (d as ArcObj).route.b.lat)
    .arcEndLng((d) => (d as ArcObj).route.b.lng)
    .arcAltitudeAutoScale(0.36)
    .arcCurveResolution(48)
    .arcCircularResolution(4)
    .arcStroke((d) => {
      const { route, comet } = d as ArcObj;
      return strokeOf(route) * (comet ? 1.6 : 1);
    })
    .arcColor((d: object) => {
      const { route, comet } = d as ArcObj;
      const c = colorOf(route.slot, data.by, mode());
      if (comet) return mix(c, mode() === "dark" ? "#ffffff" : "#000000", 0.35);
      return rgba(c, route.upcoming ? 0.55 : 0.95);
    })
    .arcDashLength((d) => {
      const { route, comet } = d as ArcObj;
      return comet ? 0.14 : route.upcoming ? 0.012 : 1;
    })
    .arcDashGap((d) => {
      const { route, comet } = d as ArcObj;
      return comet ? 1.6 : route.upcoming ? 0.01 : 0;
    })
    .arcDashInitialGap((d) => {
      const { route, comet } = d as ArcObj;
      return comet ? hash01(route.id) * 1.6 : 0;
    })
    .arcDashAnimateTime((d) => {
      const { route, comet } = d as ArcObj;
      return comet ? 2200 + Math.min(4000, route.km / 3) : 0;
    })
    .pointLat("lat")
    .pointLng("lng")
    .pointAltitude(0.004)
    .pointResolution(12)
    .pointRadius((d) => {
      const p = d as GlobePoint;
      return Math.min(0.85, 0.22 + 0.11 * Math.sqrt(p.visits)) * (p.home ? 1.25 : 1);
    })
    .pointColor((d) => ((d as GlobePoint).home ? HOME_COLOR[mode()] : PALETTE[mode()].point))
    .ringLat("lat")
    .ringLng("lng")
    .ringAltitude(0.002)
    .ringMaxRadius(2.6)
    .ringPropagationSpeed(1.3)
    .ringRepeatPeriod(1700)
    .ringColor(() => (t: number) => rgba(HOME_COLOR[mode()], Math.max(0, 1 - t) * 0.9))
    .labelLat((d) => (d as GlobePoint).lat + 0.9)
    .labelLng("lng")
    .labelText("iata")
    .labelSize(1.5)
    .labelAltitude(0.006)
    .labelResolution(2)
    .labelIncludeDot(false)
    .labelColor(() => PALETTE[mode()].label)
    // подписи и кольца не перехватывают касания — они рядом с точками аэропортов
    .pointerEventsFilter((o) => {
      const t = (o as { __globeObjType?: string }).__globeObjType;
      return t !== "label" && t !== "ring";
    })
    .onArcClick((d) => tapCb({ kind: "route", route: (d as ArcObj).route }))
    .onPointClick((d) => tapCb({ kind: "point", point: d as GlobePoint }))
    .onGlobeClick(({ lat, lng }) => tapCb({ kind: "globe", lat, lng }));

  function applyLook() {
    const md = mode();
    const pal = PALETTE[md];
    const mat = globe.globeMaterial() as MeshPhongMaterial;
    if (look.style === "night") {
      nightTex ??= new TextureLoader().load(NIGHT_URL, () => {
        if (look.style === "night") applyLook();
      });
      nightTex.colorSpace = SRGBColorSpace;
      const loaded = !!nightTex.image;
      mat.map = loaded ? nightTex : null;
      // огни городов светятся сами, независимо от освещения сцены
      mat.emissiveMap = loaded ? nightTex : null;
      mat.emissive.set(loaded ? "#ffffff" : "#000000");
      mat.emissiveIntensity = 0.55;
      mat.color.set(loaded ? "#ffffff" : pal.globe);
      mat.shininess = 4;
    } else {
      mat.map = null;
      mat.emissiveMap = null;
      mat.emissive.set("#000000");
      mat.color.set(pal.globe);
      mat.shininess = md === "dark" ? 6 : 2;
    }
    mat.needsUpdate = true;
    dots.visible = look.style === "dots";
    dotMat.color.set(pal.dots);
    stars.visible = md === "dark";
    globe
      .atmosphereColor(look.style === "night" ? "#5b8cff" : pal.atmosphere)
      .atmosphereAltitude(md === "dark" ? 0.2 : 0.14);
    const t = look.reduced ? 0 : 900;
    globe.arcsTransitionDuration(t).pointsTransitionDuration(look.reduced ? 0 : 600);
    autoRotate();
    applyData();
  }

  function applyData() {
    const visible =
      data.play === undefined
        ? data.routes
        : data.routes.filter((r) => r.firstPlay < (data.play ?? 0));
    const arcs: ArcObj[] = [];
    for (const r of visible) {
      let c = arcCache.get(r);
      if (!c) {
        c = { base: { route: r, comet: false }, comet: { route: r, comet: true } };
        arcCache.set(r, c);
      }
      arcs.push(c.base);
      if (!look.reduced && !r.upcoming && data.play === undefined) arcs.push(c.comet);
    }
    globe.arcsData(arcs);
    const pts =
      data.play === undefined
        ? data.points
        : data.points.filter((p) => p.home || visible.some((r) => r.a === p || r.b === p));
    globe.pointsData(pts);
    const home = pts.filter((p) => p.home);
    globe.ringsData(look.reduced ? [] : home);
    const top = [...pts]
      .filter((p) => p.visits > 0 || p.home)
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8);
    globe.labelsData(top);
  }

  function resize() {
    if (!host) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w && h) globe.width(w).height(h);
  }

  return {
    globe,
    mount(target: HTMLElement) {
      host = target;
      target.appendChild(el);
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(target);
      globe.resumeAnimation();
    },
    unmount() {
      globe.pauseAnimation();
      ro?.disconnect();
      el.remove();
      host = undefined;
    },
    onReady(cb: () => void) {
      if (ready) cb();
      else readyCbs.push(cb);
    },
    setLook(next: Look) {
      look = next;
      applyLook();
    },
    setData(next: SceneData) {
      data = next;
      applyData();
    },
    setPlaying(p: boolean) {
      playing = p;
      autoRotate();
    },
    onTap(cb: (t: Tap) => void) {
      tapCb = cb;
    },
    fitAltitude() {
      const aspect = host ? host.clientWidth / Math.max(1, host.clientHeight) : 0.5;
      // широкое окно (десктоп): шар меньше — сверху заголовок и счётчики, снизу легенда
      return fitAltitude(aspect, aspect > 1.2 ? 0.74 : 0.9);
    },
    pov() {
      return globe.pointOfView();
    },
    /** Сколько км земной поверхности в одном CSS-пикселе в центре экрана. */
    kmPerPx() {
      const h = host?.clientHeight || 800;
      const alt = globe.pointOfView().altitude;
      return (6371 * 2 * alt * Math.tan(((FOV / 2) * Math.PI) / 180)) / h;
    },
    flyTo(lat: number, lng: number, altitude?: number, ms = 1000) {
      globe.pointOfView(
        { lat, lng, altitude: altitude ?? globe.pointOfView().altitude },
        look.reduced ? 0 : ms,
      );
    },
    /** Квадратный снимок глобуса size×size: без звёзд, с прозрачным фоном. */
    snapshot(size: number, altitude = 2.1): HTMLCanvasElement {
      const r = globe.renderer();
      const prevSize = r.getSize(new Vector2());
      const prevRatio = r.getPixelRatio();
      const prevAspect = camera.aspect;
      const prevPos = camera.position.clone();
      const starsVisible = stars.visible;
      stars.visible = false;
      camera.position.setLength(R * (1 + altitude));
      r.setPixelRatio(1);
      r.setSize(size, size, false);
      camera.aspect = 1;
      camera.updateProjectionMatrix();
      r.render(scene, camera);
      const out = document.createElement("canvas");
      out.width = size;
      out.height = size;
      out.getContext("2d")?.drawImage(r.domElement, 0, 0);
      stars.visible = starsVisible;
      camera.position.copy(prevPos);
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
      r.setPixelRatio(prevRatio);
      r.setSize(prevSize.x, prevSize.y, false);
      return out;
    },
  };
}
