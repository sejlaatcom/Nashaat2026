// المجالات الست للنشاط الطلابي
export const DOMAINS = [
  { id: 'cit', name: 'المواطنة والحياة', color: '#1f9d63', soft: '#e3f6ec', icon: 'sprout' },
  { id: 'sci', name: 'العلوم والتقنية', color: '#2f6fe4', soft: '#e5eefd', icon: 'bulb' },
  { id: 'cul', name: 'الثقافة والفنون', color: '#c23b8a', soft: '#fbe7f3', icon: 'palette' },
  { id: 'sco', name: 'النشاط الكشفي', color: '#9a6a2f', soft: '#f5ece0', icon: 'fleur' },
  { id: 'spo', name: 'الرياضة والصحة', color: '#e8590c', soft: '#fff0e6', icon: 'run' },
  { id: 'day', name: 'الأيام والمناسبات', color: '#c99a06', soft: '#fdf6dc', icon: 'calendar' },
];

export const DOMAIN = Object.fromEntries(DOMAINS.map(d => [d.id, d]));

// المراحل
export const STAGES = [
  { id: 'e', name: 'الطفولة المبكرة', short: 'الطفولة المبكرة' },
  { id: 'p', name: 'المرحلة الابتدائية', short: 'الابتدائية' },
  { id: 'm', name: 'المرحلة المتوسطة', short: 'المتوسطة' },
  { id: 'h', name: 'المرحلة الثانوية', short: 'الثانوية' },
];
export const STAGE = Object.fromEntries(STAGES.map(s => [s.id, s]));

export const LEVELS = ['وزاري', 'إدارة تعليم', 'مدرسي'];

export const PLACES = ['قاعة النشاط', 'الساحة المدرسية', 'المسرح المدرسي', 'مصادر التعلم', 'المختبر', 'الملعب', 'الفصول الدراسية', 'معمل الحاسب'];

export const TIMES = ['حصة النشاط', 'الاستراحة', 'الطابور الصباحي', 'بعد نهاية اليوم الدراسي'];
