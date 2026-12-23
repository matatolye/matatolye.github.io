// MatAtölye · WebRTC (STUN/TURN) ve Canlı Oda Kalite Ayarları
// GitHub Pages + Firebase Firestore üzerinde en fazla 4 kişilik (1 öğretmen + 3 öğrenci) P2P Mesh için optimize edilmiştir.

export const RTC_CONFIG = {
  // En fazla 4 katılımcı (1 öğretmen + 3 öğrenci)
  maxParticipants: 4,

  // ICE sunucuları: Varsayılan olarak ücretsiz Google STUN sunucuları tanımlıdır.
  // Sıkı okul / MEB / kurumsal ağlarda gerekirse aşağıya kendi TURN sunucunu ekleyebilirsin:
  // { urls: "turn:sunucu-adresin.com:3478", username: "kullanici", credential: "sifre" }
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
  ],

  // İnternet ve işlemci dostu kamera ayarları (480p–720p, akıcı 20 fps)
  cameraConstraints: {
    width: { ideal: 854, max: 1280 },
    height: { ideal: 480, max: 720 },
    frameRate: { ideal: 20, max: 24 },
  },

  // Mikrofon ses temizleme ayarları
  audioConstraints: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },

  // Ekran paylaşımı ayarları (metin/PDF netliği yüksek, düşük kare hızı: 10–15 fps)
  screenConstraints: {
    width: { ideal: 1600, max: 1920 },
    height: { ideal: 900, max: 1080 },
    frameRate: { ideal: 12, max: 15 },
  },

  // Belge kamerası ayarları (defter/kitap yazıları okunaklı ama hafif)
  docCameraConstraints: {
    width: { ideal: 1280, max: 1600 },
    height: { ideal: 720, max: 1080 },
    frameRate: { ideal: 15, max: 20 },
  },

  // İsteğe bağlı bant genişliği tavanları (bps)
  maxCameraBitrate: 650_000,
  maxScreenBitrate: 950_000,

  // Bağlantı yoklama ve kopma temizliği (ms)
  presenceHeartbeatMs: 12_000,
  presenceStaleMs: 34_000,
  roomTtlMs: 3 * 60 * 60 * 1000, // 3 saat
};
