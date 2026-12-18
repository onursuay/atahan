// Küp (voxel) boyutu: dünyanın tüm yıkılabilir parçaları bu boyuttadır (metre).
// Klasik büyük şehir hizalaması (0.5 m) ve ince detaylı iç mekânlar (FINE = 0.25 m).
export const VOXEL_SIZE = 0.5;
export const FINE = 0.25;

// Mobil cihaz / telefon tespiti: bellek ve FPS koruması için hafif mod açılır
export const IS_MOBILE = typeof navigator !== 'undefined' && (
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
  (typeof window !== 'undefined' && 'ontouchstart' in window && Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 900)
);
