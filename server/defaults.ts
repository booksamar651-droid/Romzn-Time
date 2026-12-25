import { calculateDailyPrayerSchedule } from '../src/lib/prayerCalc.js';
import type {
  MadrasaNotice,
  PortalInfo,
  PrayerSettings,
  PwaConfig,
  ReminderRule,
  TimetableEntry,
  VoiceSettings,
} from '../src/types.js';

export const DEFAULT_RULES: ReminderRule[] = [
  {
    id: 'sehri-25',
    eventType: 'sehri',
    minutesBefore: 25,
    enabled: true,
    label: '25 min before Sehri ends',
    messages: {
      bn: 'সম্মানিত মুসল্লিগণ, সেহেরির সময় শেষ হতে আর ২৫ মিনিট বাকি রয়েছে। সকলকে সেহেরি গ্রহণের অনুরোধ করা হচ্ছে।',
      ar: 'أيها المسلمون الكرام، بقي خمس وعشرون دقيقة على انتهاء وقت السحور. يرجى الاستعداد لتناول السحور.',
      ur: 'معزز حضرات، سحری کا وقت ختم ہونے میں پچیس منٹ باقی ہیں۔ تمام روزہ داروں سے سحری مکمل کرنے کی درخواست ہے۔',
      en: 'Respected brothers and sisters, 25 minutes remain until Sehri ends. Please prepare to complete your meal.',
    },
    audioFiles: {},
  },
  {
    id: 'sehri-10',
    eventType: 'sehri',
    minutesBefore: 10,
    enabled: true,
    label: '10 min before Sehri ends',
    messages: {
      bn: 'সম্মানিত মুসল্লিগণ, সেহেরির সময় শেষ হতে আর ১০ মিনিট বাকি রয়েছে।',
      ar: 'أيها المسلمون الكرام، بقي عشر دقائق على انتهاء وقت السحور.',
      ur: 'معزز حضرات، سحری کا وقت ختم ہونے میں دس منٹ باقی ہیں۔',
      en: 'Respected brothers and sisters, 10 minutes remain until Sehri ends.',
    },
    audioFiles: {},
  },
  {
    id: 'sehri-5',
    eventType: 'sehri',
    minutesBefore: 5,
    enabled: true,
    label: '5 min before Sehri ends',
    messages: {
      bn: 'সম্মানিত মুসল্লিগণ, সেহেরির সময় শেষ হতে আর মাত্র ৫ মিনিট বাকি রয়েছে। অনুগ্রহ করে খাওয়া-দাওয়া দ্রুত শেষ করুন।',
      ar: 'أيها المسلمون الكرام، لم يبق سوى خمس دقائق على انتهاء وقت السحور. يرجى إنهاء الطعام والشراب.',
      ur: 'معزز حضرات، سحری کا وقت ختم ہونے میں صرف پانچ منٹ باقی ہیں۔ برائے مہربانی جلد سحری ختم کر لیں۔',
      en: 'Respected brothers and sisters, only 5 minutes remain until Sehri ends. Please finish eating and drinking promptly.',
    },
    audioFiles: {},
  },
  {
    id: 'sehri-0',
    eventType: 'sehri',
    minutesBefore: 0,
    enabled: true,
    label: 'Exact Sehri ending time',
    messages: {
      bn: 'সম্মানিত মুসল্লিগণ, সেহেরির সময় শেষ হয়ে গিয়েছে। সকলকে ফজরের নামাজের প্রস্তুতি গ্রহণ করার অনুরোধ করা হচ্ছে।',
      ar: 'أيها المسلمون الكرام، انتهى وقت السحور. يرجى الاستعداد لصلاة الفجر.',
      ur: 'معزز حضرات، سحری کا وقت ختم ہو چکا ہے۔ تمام حضرات سے نمازِ فجر کی تیاری کی درخواست ہے۔',
      en: 'Respected brothers and sisters, Sehri time has now ended. Please prepare for Fajr prayer.',
    },
    audioFiles: {},
  },
  {
    id: 'iftar-30',
    eventType: 'iftar',
    minutesBefore: 30,
    enabled: true,
    label: '30 min before Iftar',
    messages: {
      bn: 'আলহামদুলিল্লাহ! ইফতারের সময় হতে আর ৩০ মিনিট বাকি রয়েছে। সকলকে দোয়া ও প্রস্তুতি গ্রহণ করার অনুরোধ করা হচ্ছে।',
      ar: 'الحمد لله، بقي ثلاثون دقيقة على وقت الإفطار. يرجى الاستعداد والإكثار من الدعاء.',
      ur: 'الحمد للہ! افطار کے وقت میں تیس منٹ باقی ہیں۔ تمام حضرات سے دعا اور تیاری کی درخواست ہے۔',
      en: 'Alhamdulillah! 30 minutes remain until Iftar time. Please begin preparations and remember the community in your prayers.',
    },
    audioFiles: {},
  },
  {
    id: 'iftar-15',
    eventType: 'iftar',
    minutesBefore: 15,
    enabled: true,
    label: '15 min before Iftar',
    messages: {
      bn: 'আলহামদুলিল্লাহ! ইফতারের সময় হতে আর ১৫ মিনিট বাকি রয়েছে। দোয়া কবুলের এই সময়ে বেশি বেশি দোয়া করুন।',
      ar: 'الحمد لله، بقي خمس عشرة دقيقة على وقت الإفطار. أكثروا من الدعاء في هذا الوقت المبارك.',
      ur: 'الحمد للہ! افطار کے وقت میں پندرہ منٹ باقی ہیں۔ اس مبارک وقت میں کثرت سے دعا کریں۔',
      en: 'Alhamdulillah! 15 minutes remain until Iftar time. Please make sincere dua during these blessed moments.',
    },
    audioFiles: {},
  },
  {
    id: 'iftar-5',
    eventType: 'iftar',
    minutesBefore: 5,
    enabled: true,
    label: '5 min before Iftar',
    messages: {
      bn: 'আলহামদুলিল্লাহ! ইফতারের সময় হতে আর ৫ মিনিট বাকি রয়েছে। সকল রোজাদারকে প্রস্তুতি গ্রহণ করার অনুরোধ করা হচ্ছে।',
      ar: 'الحمد لله، بقي خمس دقائق على وقت الإفطار. يرجى من جميع الصائمين الاستعداد.',
      ur: 'الحمد للہ! افطار کے وقت میں پانچ منٹ باقی ہیں۔ تمام روزہ داروں سے تیاری کی درخواست ہے۔',
      en: 'Alhamdulillah! 5 minutes remain until Iftar time. All fasting brothers and sisters are requested to prepare.',
    },
    audioFiles: {},
  },
  {
    id: 'iftar-0',
    eventType: 'iftar',
    minutesBefore: 0,
    enabled: true,
    label: 'Exact Iftar time & Maghrib Adhan',
    messages: {
      bn: 'আলহামদুলিল্লাহ! ইফতারের সময় হয়ে গিয়েছে। এখন মাগরিবের আজান হচ্ছে।',
      ar: 'الحمد لله، حان وقت الإفطار. الآن يرفع أذان المغرب.',
      ur: 'الحمد للہ! افطار کا وقت ہو چکا ہے۔ اب مغرب کی اذان ہو رہی ہے۔',
      en: 'Alhamdulillah! It is now time for Iftar. The Maghrib Adhan will now follow.',
    },
    audioFiles: {},
    playAdhanAfter: true,
  },
];

export function formatDateInZone(epochMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(epochMs));
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function generateSeedTimetable(timeZone: string, prayerSettings?: PrayerSettings): TimetableEntry[] {
  const ps = prayerSettings ?? createDefaultPrayerSettings();
  const today = formatDateInZone(Date.now(), timeZone);
  const startDate = addDaysToDateString(today, -2);
  const entries: TimetableEntry[] = [];
  for (let i = 0; i < 30; i++) {
    const date = addDaysToDateString(startDate, i);
    const calc = calculateDailyPrayerSchedule(date, {
      latitude: ps.latitude,
      longitude: ps.longitude,
      timezone: timeZone,
      asrMadhhab: ps.asrMadhhab,
      method: ps.method,
      taraweehDefault: ps.defaultTaraweehTime,
    });
    entries.push({
      day: i + 1,
      date,
      sehriEnd: calc.sehriEnd,
      iftarTime: calc.iftarTime,
    });
  }
  return entries;
}

export function createDefaultSettings(): VoiceSettings {
  return {
    locationName: 'Jamia Islamia Madinatul Uloom, Kharibari',
    timezone: 'Asia/Kolkata',
    sehriAlertsEnabled: true,
    iftarAlertsEnabled: true,
    autoAdhanEnabled: true,
    defaultLanguage: 'bn',
    volume: 0.9,
    useGeminiTts: true,
    geminiVoice: 'Charon',
    adhanAudioFile: null,
    adhanAudioLabel: null,
    rules: structuredClone(DEFAULT_RULES),
    dateOverrides: {},
  };
}

export function createDefaultPrayerSettings(): PrayerSettings {
  return {
    country: 'India',
    state: 'West Bengal',
    district: 'Darjeeling',
    city: 'Kharibari',
    area: 'Jamia Islamia Area',
    latitude: 26.5646,
    longitude: 88.1449,
    locationLabel: 'Kharibari (Jamia Area)',
    timezone: 'Asia/Kolkata',
    defaultTimeFormat: '12h',
    asrMadhhab: 'hanafi',
    method: 'karachi',
    hijriMethod: 'local_moon_sighting',
    hijriOffsetDays: 0,
    bengaliOffsetDays: 0,
    moonSightingConfirmed: false,
    officialRamadanStartDate: null,
    moonSightingNote: '',
    moonSightingConfirmedAt: null,
    moonSightingApprovedBy: null,
    defaultTaraweehTime: null,
    countdowns: {
      showTripleDate: true,
      showPrayerCountdowns: true,
      showSehriCountdown: true,
      showIftarCountdown: true,
      showTaraweehCountdown: true,
    },
  };
}

export function createDefaultPwaConfig(): PwaConfig {
  return {
    appName: 'Ramadan 1448 - Jamia Islamia',
    shortName: 'Ramadan 1448',
    description:
      'Jamia Islamia Madinatul Uloom Kharibari Ramadan Portal — Sehri & Iftar timetable, voice announcements, prayer information, and madrasa notices.',
    themeColor: '#0F5132',
    backgroundColor: '#F8F6F1',
    installPromptEnabled: true,
    customIconFile: null,
    customIconUrl: null,
    appVersion: '1.0.0',
    releaseNote: 'Initial installable PWA release with offline timetable access and push alerts.',
    lastPublishedAt: new Date().toISOString(),
    pushCategories: {
      sehri: true,
      iftar: true,
      prayer: true,
      notice: true,
      announcement: true,
    },
  };
}

export function createDefaultNotices(): MadrasaNotice[] {
  return [
    {
      id: 'notice-welcome',
      title: 'Welcome to the Ramadan 1448 Official Portal',
      body: 'Install this app on your phone home screen for offline access to the approved Jamia Islamia Madinatul Uloom Kharibari Sehri & Iftar timetable, daily prayer information, and timely push alerts.',
      category: 'announcement',
      pinned: true,
      createdAt: new Date().toISOString(),
      pushSent: 0,
    },
    {
      id: 'notice-taraweeh',
      title: 'Taraweeh & Khatm-ul-Quran Schedule',
      body: 'Isha congregation and 20 Rak’ah Taraweeh prayers begin promptly after Iftar. Kindly arrive 10 minutes early and keep mobile devices silent inside the prayer hall.',
      category: 'prayer',
      pinned: false,
      createdAt: new Date().toISOString(),
      pushSent: 0,
    },
  ];
}

export function createDefaultPortalInfo(): PortalInfo {
  return {
    madrasa: {
      name: 'Jamia Islamia Madinatul Uloom',
      arabicName: 'جامعة إسلامية مدينة العلوم خاري باري',
      tagline: 'Serving Sacred Knowledge, Community Worship & Ramadan Guidance',
      address: 'Kharibari, District Darjeeling, West Bengal, India',
      establishedYear: '',
      phone: '',
      email: '',
      website: '',
      description: {
        bn: 'জামিয়া ইসলামিয়া মদিনাতুল উলুম খারিবাড়ি একটি ঐতিহ্যবাহী দ্বীনি শিক্ষা প্রতিষ্ঠান। এই অফিসিয়াল রমজান পোর্টালের মাধ্যমে সেহেরি, ইফতার, নামাজের সময়সূচি ও গুরুত্বপূর্ণ ঘোষণা সরাসরি মুসল্লি, ছাত্র ও অভিভাবকদের কাছে পৌঁছে দেওয়া হয়।',
        ar: 'جامعة إسلامية مدينة العلوم خاري باري مؤسسة تعليمية إسلامية مباركة تقدم أوقات السحور والإفطار والصلوات والإعلانات الرسمية لخدمة المجتمع.',
        ur: 'جامعہ اسلامیہ مدینۃ العلوم خاری باڑی ایک دینی تعلیمی ادارہ ہے جو رمضان کے اوقاتِ سحر و افطار، نماز کے اوقات اور سرکاری اعلانات عوام تک پہنچاتا ہے۔',
        en: 'Jamia Islamia Madinatul Uloom Kharibari is an Islamic educational institution dedicated to sacred learning and community service. This official portal shares verified Sehri, Iftar, prayer times, and madrasa notices.',
      },
      bannerMessage: '',
      bannerVisible: false,
    },
    donation: {
      enabled: true,
      title: 'Support Jamia Islamia & Ramadan Iftar',
      subtitle: 'Sadaqah, Zakat, Fitrah & Madrasa Education Fund',
      bankName: '',
      accountName: 'Jamia Islamia Madinatul Uloom Kharibari',
      accountNumber: '',
      ifscCode: '',
      branch: 'Kharibari',
      upiId: '',
      purposes: [
        'Daily Ramadan Iftar for Students & Community',
        'Zakat & Fitrah Distribution to Eligible Families',
        'Madrasa Education, Hifz & Boarding Support',
        'Masjid Maintenance & Sound System',
      ],
      note: 'Administrators can update official bank and UPI details from the Admin Panel under Website & Info.',
    },
    customDailyDua: null,
  };
}
