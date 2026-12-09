// Заглушка h3-js (~550 KB): нужна только гекс-слоям globe.gl, которые Contrail не использует.
const unsupported = (): never => {
  throw new Error("h3-js is not bundled");
};
export const latLngToCell = unsupported;
export const cellToLatLng = unsupported;
export const cellToBoundary = unsupported;
export const polygonToCells = unsupported;
