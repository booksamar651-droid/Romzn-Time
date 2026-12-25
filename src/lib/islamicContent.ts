import type { VoiceLanguage } from '../types';

export interface DailyDuaItem {
  id: string;
  title: string;
  occasion: Record<VoiceLanguage, string>;
  arabic: string;
  transliteration: string;
  translations: Record<VoiceLanguage, string>;
  reference: string;
}

export interface IslamicReminderItem {
  id: string;
  topic: Record<VoiceLanguage, string>;
  text: Record<VoiceLanguage, string>;
  source: string;
}

export const DAILY_DUAS: DailyDuaItem[] = [
  {
    id: 'dua-sehri-niyyah',
    title: 'Niyyah for Fasting (Sehri)',
    occasion: {
      bn: 'রোজার নিয়ত (সেহেরির সময়)',
      ar: 'نية الصيام (عند السحور)',
      ur: 'روزے کی نیت (سحری کے وقت)',
      en: 'Intention for Fasting (at Sehri)',
    },
    arabic: 'نَوَيْتُ أَنْ أَصُومَ غَدًا مِّنْ شَهْرِ رَمَضَانَ الْمُبَارَكِ فَرْضًا لَّكَ يَا اللّٰهُ فَتَقَبَّلْ مِنِّي إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ',
    transliteration: 'Nawaitu an asuma ghadam min shahri Ramadanal-mubarak fardal-laka ya Allahu fataqabbal minni innaka antas-Sami’ul-‘Alim.',
    translations: {
      bn: 'হে আল্লাহ! আমি আগামীকাল পবিত্র রমজান মাসের ফরজ রোজা রাখার নিয়ত করলাম। আপনি আমার পক্ষ থেকে তা কবুল করুন। নিশ্চয়ই আপনি সর্বশ্রোতা, সর্বজ্ঞ।',
      ar: 'نويت أن أصوم غداً من شهر رمضان المبارك فرضاً لك يا الله فتقبل مني إنك أنت السميع العليم.',
      ur: 'اے اللہ! میں نے کل ماہِ رمضان المبارک کا فرض روزہ رکھنے کی نیت کی۔ پس تو میری طرف سے اسے قبول فرما، بے شک تو سننے والا اور جاننے والا ہے۔',
      en: 'O Allah, I intend to keep the obligatory fast tomorrow in the blessed month of Ramadan for Your sake. Accept it from me; indeed, You are the All-Hearing, the All-Knowing.',
    },
    reference: 'Traditional Ramadan Niyyah',
  },
  {
    id: 'dua-iftar',
    title: 'Dua for Breaking Fast (Iftar)',
    occasion: {
      bn: 'ইফতারের দোয়া',
      ar: 'دعاء الإفطار',
      ur: 'افطار کی دعا',
      en: 'Supplication at Iftar',
    },
    arabic: 'اللّٰهُمَّ لَكَ صُمْتُ وَعَلٰى رِزْقِكَ أَفْطَرْتُ',
    transliteration: 'Allahumma laka sumtu wa ‘ala rizqika aftartu.',
    translations: {
      bn: 'হে আল্লাহ! আমি আপনার জন্যই রোজা রেখেছি এবং আপনারই দেওয়া রিজিক দ্বারা ইফতার করছি।',
      ar: 'اللهم لك صمت وعلى رزقك أفطرت.',
      ur: 'اے اللہ! میں نے تیرے ہی لیے روزہ رکھا اور تیرے ہی عطا کردہ رزق سے افطار کیا۔',
      en: 'O Allah, I fasted for You and with Your provision I break my fast.',
    },
    reference: 'Sunan Abi Dawud 2358',
  },
  {
    id: 'dua-thirst-quenched',
    title: 'After Breaking Fast',
    occasion: {
      bn: 'ইফতারের পরের দোয়া',
      ar: 'بعد الإفطار',
      ur: 'افطار کے بعد کی دعا',
      en: 'After Taking First Sip of Iftar',
    },
    arabic: 'ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللّٰهُ',
    transliteration: 'Dhahabaz-zama’u wabtallatil-‘uruqu wa thabatal-ajru in sha’Allah.',
    translations: {
      bn: 'পিপাসা দূর হয়েছে, শিরা-উপশিরা সিক্ত হয়েছে এবং ইনশাআল্লাহ সওয়াব নিশ্চিত হয়েছে।',
      ar: 'ذهب الظمأ وابتلت العروق وثبت الأجر إن شاء الله.',
      ur: 'پیاس بجھ گئی، رگیں تر ہو گئیں اور ان شاء اللہ اجر ثابت ہو گیا۔',
      en: 'The thirst has gone, the veins are moistened, and the reward is confirmed, if Allah wills.',
    },
    reference: 'Sunan Abi Dawud 2357',
  },
  {
    id: 'dua-maghfirah',
    title: 'Seeking Forgiveness',
    occasion: {
      bn: 'ক্ষমা প্রার্থনার দোয়া',
      ar: 'دعاء الاستغفار',
      ur: 'مغفرت کی دعا',
      en: 'Supplication for Mercy & Forgiveness',
    },
    arabic: 'رَبَّنَا ظَلَمْنَا أَنفُسَنَا وَإِن لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ',
    transliteration: 'Rabbana zalamna anfusana wa illam taghfir lana wa tarhamna lanakunanna minal-khasirin.',
    translations: {
      bn: 'হে আমাদের রব! আমরা নিজেদের ওপর জুলুম করেছি। যদি আপনি আমাদের ক্ষমা না করেন এবং আমাদের ওপর দয়া না করেন, তবে আমরা অবশ্যই ক্ষতিগ্রস্তদের অন্তর্ভুক্ত হব।',
      ar: 'ربنا ظلمنا أنفسنا وإن لم تغفر لنا وترحمنا لنكونن من الخاسرين.',
      ur: 'اے ہمارے رب! ہم نے اپنی جانوں پر ظلم کیا اور اگر تو نے ہمیں معاف نہ فرمایا اور ہم پر رحم نہ کیا تو ہم یقیناً خسارہ پانے والوں میں سے ہو جائیں گے۔',
      en: 'Our Lord, we have wronged ourselves, and if You do not forgive us and have mercy upon us, we will surely be among the losers.',
    },
    reference: 'Surah Al-A’raf 7:23',
  },
  {
    id: 'dua-laylatul-qadr',
    title: 'Dua for Laylatul Qadr',
    occasion: {
      bn: 'লাইলাতুল কদরের দোয়া',
      ar: 'دعاء ليلة القدر',
      ur: 'شبِ قدر کی دعا',
      en: 'Supplication for the Night of Decree',
    },
    arabic: 'اللّٰهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي',
    transliteration: 'Allahumma innaka ‘Afuwwun tuhibbul-‘afwa fa‘fu ‘anni.',
    translations: {
      bn: 'হে আল্লাহ! নিশ্চয়ই আপনি ক্ষমাশীল, ক্ষমা করাকে ভালোবাসেন; তাই আমাকে ক্ষমা করে দিন।',
      ar: 'اللهم إنك عفو تحب العفو فاعف عني.',
      ur: 'اے اللہ! بے شک تو معاف فرمانے والا ہے، معافی کو پسند فرماتا ہے، پس مجھے معاف فرما دے۔',
      en: 'O Allah, You are Most Forgiving, and You love to forgive, so forgive me.',
    },
    reference: 'Jami‘ at-Tirmidhi 3513',
  },
  {
    id: 'dua-guidance',
    title: 'Steadfastness & Guidance',
    occasion: {
      bn: 'হেদায়েত ও দ্বীনের ওপর অটল থাকার দোয়া',
      ar: 'دعاء الثبات والهداية',
      ur: 'ہدایت اور استقامت کی دعا',
      en: 'Supplication for Steadfastness',
    },
    arabic: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً',
    transliteration: 'Rabbana la tuzigh qulubana ba‘da idh hadaytana wa hab lana min ladunka rahmah.',
    translations: {
      bn: 'হে আমাদের রব! আমাদের হেদায়েত দেওয়ার পর আমাদের অন্তরকে বক্র করবেন না এবং আপনার পক্ষ থেকে আমাদের রহমত দান করুন।',
      ar: 'ربنا لا تزغ قلوبنا بعد إذ هديتنا وهب لنا من لدنك رحمة.',
      ur: 'اے ہمارے رب! ہمیں ہدایت عطا فرمانے کے بعد ہمارے دلوں کو ٹیڑھا نہ کر اور ہمیں اپنے پاس سے رحمت عطا فرما۔',
      en: 'Our Lord, let not our hearts deviate after You have guided us and grant us from Yourself mercy.',
    },
    reference: 'Surah Ali ‘Imran 3:8',
  },
];

export const ISLAMIC_REMINDERS: IslamicReminderItem[] = [
  {
    id: 'rem-fasting-reward',
    topic: {
      bn: 'রোজার অসীম প্রতিদান',
      ar: 'أجر الصيام',
      ur: 'روزے کا اجر',
      en: 'The Reward of Fasting',
    },
    text: {
      bn: 'রাসূলুল্লাহ (সা.) ইরশাদ করেছেন: যে ব্যক্তি ঈমানের সাথে এবং সওয়াবের আশায় রমজানের রোজা রাখে, তার পূর্ববর্তী গুনাহসমূহ ক্ষমা করে দেওয়া হয়।',
      ar: 'قال رسول الله ﷺ: من صام رمضان إيماناً واحتساباً غُفر له ما تقدم من ذنبه.',
      ur: 'رسول اللہ ﷺ نے فرمایا: جس نے ایمان اور ثواب کی نیت کے ساتھ رمضان کے روزے رکھے، اس کے پچھلے گناہ معاف کر دیے جاتے ہیں۔',
      en: 'The Prophet (peace be upon him) said: Whoever fasts Ramadan out of faith and in the hope of reward, his previous sins will be forgiven.',
    },
    source: 'Sahih al-Bukhari 38',
  },
  {
    id: 'rem-iftar-dua',
    topic: {
      bn: 'দোয়া কবুলের মুহূর্ত',
      ar: 'ساعة استجابة الدعاء',
      ur: 'قبولیتِ دعا کی گھڑی',
      en: 'Moment of Accepted Supplication',
    },
    text: {
      bn: 'ইফতারের পূর্বে রোজাদারের দোয়া অত্যন্ত মূল্যবান। পরিবার, উম্মাহ ও মাদ্রাসার কল্যাণের জন্য আন্তরিকভাবে দোয়া করুন।',
      ar: 'للصائم عند فطره دعوة ما تُرد. أكثروا من الدعاء لأنفسكم وأهليكم والأمة.',
      ur: 'افطار کے وقت روزہ دار کی دعا رد نہیں کی جاتی۔ اپنے، اپنے اہلِ خانہ اور امتِ مسلمہ کے لیے دعا کریں۔',
      en: 'The supplication of the fasting person at the time of breaking fast is not rejected. Pray sincerely for your family and the entire community.',
    },
    source: 'Sunan Ibn Majah 1753',
  },
  {
    id: 'rem-quran-month',
    topic: {
      bn: 'রমজান ও কুরআন',
      ar: 'رمضان والقرآن',
      ur: 'رمضان اور قرآن',
      en: 'Ramadan & the Noble Quran',
    },
    text: {
      bn: 'রমজান মাসই হলো সেই মাস, যাতে নাজিল করা হয়েছে পবিত্র কুরআন—যা মানুষের জন্য হেদায়েত এবং সত্য ও মিথ্যার পার্থক্যকারী।',
      ar: 'شهر رمضان الذي أُنزل فيه القرآن هدىً للناس وبينات من الهدى والفرقان.',
      ur: 'رمضان وہ مہینہ ہے جس میں قرآن نازل کیا گیا جو لوگوں کے لیے ہدایت اور حق و باطل میں فرق کرنے والی کھلی نشانیاں ہے۔',
      en: 'The month of Ramadan is that in which was revealed the Quran, a guidance for the people and clear proofs of guidance and criterion.',
    },
    source: 'Surah Al-Baqarah 2:185',
  },
  {
    id: 'rem-charity',
    topic: {
      bn: 'দান ও সাদাকাহর ফজিলত',
      ar: 'فضل الصدقة في رمضان',
      ur: 'رمضان میں صدقہ کی فضیلت',
      en: 'Generosity & Charity',
    },
    text: {
      bn: 'রমজান মাসে রাসূলুল্লাহ (সা.) সবচেয়ে বেশি দানশীল ছিলেন। অসহায় ও দরিদ্রদের ইফতার এবং মাদ্রাসার এতিম ছাত্রদের পাশে দাঁড়ান।',
      ar: 'كان النبي ﷺ أجود الناس، وكان أجود ما يكون في رمضان.',
      ur: 'نبی کریم ﷺ سب سے زیادہ سخی تھے اور رمضان میں آپ کی سخاوت سب سے زیادہ بڑھ جاتی تھی۔',
      en: 'The Messenger of Allah (peace be upon him) was the most generous of people, and he was most generous during Ramadan.',
    },
    source: 'Sahih al-Bukhari 6',
  },
  {
    id: 'rem-suhoor-blessing',
    topic: {
      bn: 'সেহেরির বরকত',
      ar: 'بركة السحور',
      ur: 'سحری کی برکت',
      en: 'Blessing in Suhoor',
    },
    text: {
      bn: 'তোমরা সেহেরি খাও, কেননা সেহেরির মধ্যে বরকত নিহিত রয়েছে। অন্তত এক ঢোক পানি হলেও গ্রহণ করো।',
      ar: 'تسحروا فإن في السحور بركة.',
      ur: 'سحری کھایا کرو، کیونکہ سحری کھانے میں برکت ہے۔',
      en: 'Take Suhoor (the pre-dawn meal), for indeed there is blessing in Suhoor.',
    },
    source: 'Sahih al-Bukhari 1923',
  },
];

export function getDuaForRamadanDay(day: number): DailyDuaItem {
  const safeDay = Number.isFinite(day) && day > 0 ? Math.floor(day) : 1;
  return DAILY_DUAS[(safeDay - 1) % DAILY_DUAS.length];
}
