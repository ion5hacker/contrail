// Заглушка three/webgpu: globe.gl тянет WebGPU-рендерер и вычисления для тепловых карт,
// которые Contrail не использует. Подменяется в vite.config.ts — минус сотни KB в чанке глобуса.
const unsupported = () => {
  throw new Error("WebGPU is not bundled");
};
export class WebGPURenderer {
  constructor() {
    unsupported();
  }
}
export class StorageInstancedBufferAttribute {
  constructor() {
    unsupported();
  }
}
