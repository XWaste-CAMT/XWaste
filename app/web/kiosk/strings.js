/* Kiosk text in every language (TH / EN / 中文 / 한국어), and the hand pictogram. */
export const STR = {
  ready_h: { en: 'Hold your item up to the camera', th: 'ถือขยะให้กล้องเห็น', zh: '把垃圾举到摄像头前', ko: '쓰레기를 카메라에 보여주세요' },
  ready_sub: { en: 'The right bin lights up. +{n} points.', th: 'ถังที่ถูกต้องจะสว่างขึ้น +{n} คะแนน', zh: '正确的垃圾桶会亮起。+{n} 积分', ko: '맞는 통에 불이 켜져요. +{n} 포인트' },
  hold_h: { en: 'Hold still…', th: 'ถือไว้นิ่ง ๆ', zh: '请保持不动…', ko: '잠시 멈춰 주세요…' },
  looks: { en: 'Looks like', th: 'ดูเหมือน', zh: '看起来像', ko: '아마도' },
  loading_h: { en: 'Starting the AI…', th: 'กำลังเปิดระบบ AI…', zh: '正在启动 AI…', ko: 'AI 시작 중…' },
  loading_sub: { en: 'Ready in a few seconds.', th: 'อีกไม่กี่วินาที', zh: '几秒后就绪', ko: '몇 초만 기다려 주세요' },
  saving_h: { en: 'Got it!', th: 'เรียบร้อย!', zh: '识别成功！', ko: '확인했어요!' },
  camstart_h: { en: 'Starting the camera…', th: 'กำลังเปิดกล้อง…', zh: '正在打开摄像头…', ko: '카메라를 켜는 중…' },
  nocam_h: { en: 'Camera is off', th: 'กล้องปิดอยู่', zh: '摄像头已关闭', ko: '카메라가 꺼져 있어요' },
  nocam_sub: { en: 'Tap the screen to turn it on.', th: 'แตะหน้าจอเพื่อเปิดกล้อง', zh: '点按屏幕打开摄像头', ko: '화면을 눌러 카메라를 켜세요' },
  put: { en: 'Put it in the {c} bin', th: 'ทิ้งลงถัง{c}', zh: '请投入{c}垃圾桶', ko: '{c} 통에 버려 주세요' },
  this_bin: { en: 'THIS BIN', th: 'ถังนี้', zh: '这个桶', ko: '이 통' },
  points: { en: '+{n} points', th: '+{n} คะแนน', zh: '+{n} 积分', ko: '+{n} 포인트' },
  visit_items: { en: '{n} items sorted', th: 'แยกขยะแล้ว {n} ชิ้น', zh: '已分类 {n} 件', ko: '{n}개 분리배출' },
  visit_scan: { en: 'Done? Scan with your phone to collect. No app needed.', th: 'เสร็จแล้ว? สแกนด้วยมือถือเพื่อรับคะแนน ไม่ต้องลงแอป', zh: '完成了吗？用手机扫码领取积分，无需下载应用', ko: '다 하셨나요? 휴대폰으로 스캔해 포인트를 받으세요. 앱 필요 없음' },
  visit_done: { en: 'Points collected!', th: 'รับคะแนนแล้ว!', zh: '积分已领取！', ko: '포인트를 받았어요!' },
  this_visit: { en: 'This visit: {n} items · {p} points', th: 'ครั้งนี้: {n} ชิ้น · {p} คะแนน', zh: '本次：{n} 件 · {p} 积分', ko: '이번 방문: {n}개 · {p}포인트' },
  qr_after: { en: 'One QR for all your items when you’re done', th: 'ทิ้งครบแล้วสแกน QR ครั้งเดียว', zh: '全部投完后扫一次二维码', ko: '다 버린 뒤 QR 한 번만 스캔하세요' },
  cap: { en: 'Points limit reached for this visit', th: 'ครั้งนี้รับคะแนนครบแล้ว', zh: '本次积分已达上限', ko: '이번 방문 포인트 한도에 도달했어요' },
  sure: { en: '{n}% sure', th: 'มั่นใจ {n}%', zh: '把握 {n}%', ko: '확신도 {n}%' },
  learned: { en: 'Recognised from a taught example', th: 'จำได้จากตัวอย่างที่สอนไว้', zh: '根据已学习的样本识别', ko: '학습한 예시로 인식' },
  unsure_h: { en: 'Not sure. Which bin is it?', th: 'ไม่แน่ใจ ช่วยเลือกถังให้หน่อย', zh: '无法确定，属于哪个垃圾桶？', ko: '잘 모르겠어요. 어느 통인가요?' },
  likely: { en: 'Likely: {i}', th: 'น่าจะเป็น: {i}', zh: '可能是：{i}', ko: '아마도: {i}' },
  retry: { en: 'Try the camera again', th: 'ลองสแกนใหม่', zh: '重新扫描', ko: '다시 스캔하기' },
  general_hint: { en: 'Anything else, or dirty items', th: 'อื่น ๆ หรือของที่สกปรก', zh: '其他或脏污物品', ko: '그 외 또는 더러운 물건' }
};
export const HAND = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 4h6v5l3 4v15a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3V13l3-4z"/><path d="M18 19h12"/><path d="M12 30l6-2h12c2 0 3 2 2 3l-7 3"/><path d="M8 33l6 9h16l10-12c1-1.5-.5-3.5-2.5-2.5L30 32"/></svg>';
