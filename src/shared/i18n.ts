import type { LanguageCode, TransactionType } from './types.js';

export interface LanguageMeta {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  speechLocale: string;
  voiceSupportLevel: 'full' | 'partial';
  supportNote: string;
}

export const SUPPORTED_LANGUAGES: Record<LanguageCode, LanguageMeta> = {
  en: {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    speechLocale: 'en-IN',
    voiceSupportLevel: 'full',
    supportNote: 'Full UI, deterministic voice command parsing & spoken replies',
  },
  hi: {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLocale: 'hi-IN',
    voiceSupportLevel: 'full',
    supportNote: 'Translated UI, Devanagari & Hinglish commands + Hindi spoken replies',
  },
  kn: {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    speechLocale: 'kn-IN',
    voiceSupportLevel: 'full',
    supportNote: 'Translated UI, Kannada & Kanglish commands + Kannada spoken replies',
  },
  ta: {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    speechLocale: 'ta-IN',
    voiceSupportLevel: 'partial',
    supportNote: 'Translated UI & TTS locale (ta-IN); voice parser supports core Tamil/English mixed phrases',
  },
  te: {
    code: 'te',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    speechLocale: 'te-IN',
    voiceSupportLevel: 'partial',
    supportNote: 'Translated UI & TTS locale (te-IN); voice parser supports core Telugu/English mixed phrases',
  },
};

export interface UIStrings {
  appName: string;
  tagline: string;
  nav: {
    dashboard: string;
    voice: string;
    transactions: string;
    customers: string;
    inventory: string;
    reports: string;
    settings: string;
  };
  greeting: string;
  todaySales: string;
  todayExpenses: string;
  outstandingCredit: string;
  netCashFlow: string;
  estimatedProfit: string;
  speakToVyapaarVoice: string;
  tapToSpeak: string;
  listening: string;
  processing: string;
  confirm: string;
  cancel: string;
  save: string;
  recentTransactions: string;
  lowStockAlerts: string;
  pendingPayments: string;
  quickActions: string;
  addSale: string;
  addExpense: string;
  recordRepayment: string;
  addStock: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  shopNameLabel: string;
  preferredLanguage: string;
  startWithDemo: string;
  startFresh: string;
  noAuthNote: string;
}

export const TRANSLATIONS: Record<LanguageCode, UIStrings> = {
  en: {
    appName: 'VyapaarVoice',
    tagline: 'Your Voice. Your Business. Your Accountant.',
    nav: {
      dashboard: 'Dashboard',
      voice: 'Voice',
      transactions: 'Transactions',
      customers: 'Customers',
      inventory: 'Inventory',
      reports: 'Reports',
      settings: 'Settings',
    },
    greeting: 'Namaste',
    todaySales: "Today's Sales",
    todayExpenses: "Today's Expenses",
    outstandingCredit: 'Outstanding Credit',
    netCashFlow: 'Today Net Cash Flow',
    estimatedProfit: 'Estimated Profit',
    speakToVyapaarVoice: 'Speak to Accountant',
    tapToSpeak: 'Tap mic & speak naturally',
    listening: 'Listening...',
    processing: 'Understanding...',
    confirm: 'Confirm & Save',
    cancel: 'Cancel',
    save: 'Save',
    recentTransactions: 'Recent Transactions',
    lowStockAlerts: 'Low-Stock Alerts',
    pendingPayments: 'Customers Owing Money',
    quickActions: 'Quick Actions',
    addSale: 'Record Sale',
    addExpense: 'Add Expense',
    recordRepayment: 'Collect Udhaar',
    addStock: 'Add Stock',
    welcomeTitle: 'Welcome to VyapaarVoice',
    welcomeSubtitle: 'Manage sales, udhaar, expenses & stock just by speaking.',
    shopNameLabel: 'Merchant or Shop Name',
    preferredLanguage: 'Preferred Language',
    startWithDemo: 'Explore with Demo Store',
    startFresh: 'Start with Empty Business',
    noAuthNote: 'Instant demo access — no login or API key required.',
  },
  hi: {
    appName: 'व्यापारवॉइस',
    tagline: 'आपकी आवाज़. आपका व्यापार. आपका मुनीम.',
    nav: {
      dashboard: 'डैशबोर्ड',
      voice: 'आवाज़',
      transactions: 'लेन-देन',
      customers: 'ग्राहक खाता',
      inventory: 'स्टॉक',
      reports: 'रिपोर्ट',
      settings: 'सेटिंग्स',
    },
    greeting: 'नमस्ते',
    todaySales: 'आज की बिक्री',
    todayExpenses: 'आज का खर्च',
    outstandingCredit: 'बकाया उधार',
    netCashFlow: 'आज का शुद्ध कैश',
    estimatedProfit: 'अनुमानित लाभ',
    speakToVyapaarVoice: 'बोलकर हिसाब लिखें',
    tapToSpeak: 'माइक दबाएँ और बोलें',
    listening: 'सुन रहा हूँ...',
    processing: 'समझ रहा हूँ...',
    confirm: 'पुष्टि करें और सहेजें',
    cancel: 'रद्द करें',
    save: 'सहेजें',
    recentTransactions: 'हाल के लेन-देन',
    lowStockAlerts: 'कम स्टॉक चेतावनी',
    pendingPayments: 'बकाया ग्राहक',
    quickActions: 'त्वरित कार्य',
    addSale: 'बिक्री लिखें',
    addExpense: 'खर्च लिखें',
    recordRepayment: 'उधार जमा करें',
    addStock: 'स्टॉक जोड़ें',
    welcomeTitle: 'व्यापारवॉइस में आपका स्वागत है',
    welcomeSubtitle: 'बोलकर बिक्री, उधार, खर्च और स्टॉक का हिसाब रखें।',
    shopNameLabel: 'दुकान या व्यापारी का नाम',
    preferredLanguage: 'पसंदीदा भाषा',
    startWithDemo: 'डेमो डेटा के साथ शुरू करें',
    startFresh: 'नया खाली खाता शुरू करें',
    noAuthNote: 'बिना लॉगिन या API कुंजी के तुरंत डेमो देखें।',
  },
  kn: {
    appName: 'ವ್ಯಾಪಾರವಾಯ್ಸ್',
    tagline: 'ನಿಮ್ಮ ಧ್ವನಿ. ನಿಮ್ಮ ವ್ಯಾಪಾರ. ನಿಮ್ಮ ಲೆಕ್ಕಪತ್ರಗಾರ.',
    nav: {
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      voice: 'ಧ್ವನಿ',
      transactions: 'ವಹಿವಾಟು',
      customers: 'ಗ್ರಾಹಕರ ಖಾತೆ',
      inventory: 'ದಾಸ್ತಾನು',
      reports: 'ವರದಿಗಳು',
      settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    },
    greeting: 'ನಮಸ್ಕಾರ',
    todaySales: 'ಇಂದಿನ ಮಾರಾಟ',
    todayExpenses: 'ಇಂದಿನ ಖರ್ಚು',
    outstandingCredit: 'ಬಾಕಿ ಉದ್ರಿ',
    netCashFlow: 'ಇಂದಿನ ನಗದು ಹರಿವು',
    estimatedProfit: 'ಅಂದಾಜು ಲಾಭ',
    speakToVyapaarVoice: 'ಮಾತನಾಡಿ ಲೆಕ್ಕ ಬರೆಯಿರಿ',
    tapToSpeak: 'ಮೈಕ್ ಒತ್ತಿ ಮಾತನಾಡಿ',
    listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ...',
    processing: 'ಅರ್ಥೈಸುತ್ತಿದೆ...',
    confirm: 'ಖಚಿತಪಡಿಸಿ & ಉಳಿಸಿ',
    cancel: 'ರದ್ದುಮಾಡಿ',
    save: 'ಉಳಿಸಿ',
    recentTransactions: 'ಇತ್ತೀಚಿನ ವಹಿವಾಟುಗಳು',
    lowStockAlerts: 'ಕಡಿಮೆ ಸ್ಟಾಕ್ ಎಚ್ಚರಿಕೆ',
    pendingPayments: 'ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರು',
    quickActions: 'ತ್ವರಿತ ಕ್ರಿಯೆಗಳು',
    addSale: 'ಮಾರಾಟ ಸೇರಿಸಿ',
    addExpense: 'ಖರ್ಚು ಸೇರಿಸಿ',
    recordRepayment: 'ಬಾಕಿ ಪಾವತಿ',
    addStock: 'ಸ್ಟಾಕ್ ಸೇರಿಸಿ',
    welcomeTitle: 'ವ್ಯಾಪಾರವಾಯ್ಸ್‌ಗೆ ಸ್ವಾಗತ',
    welcomeSubtitle: 'ಮಾತಿನ ಮೂಲಕ ಮಾರಾಟ, ಉದ್ರಿ, ಖರ್ಚು ಮತ್ತು ಸ್ಟಾಕ್ ನಿರ್ವಹಿಸಿ.',
    shopNameLabel: 'ಅಂಗಡಿ ಅಥವಾ ವ್ಯಾಪಾರಿಯ ಹೆಸರು',
    preferredLanguage: 'ಆದ್ಯತೆಯ ಭಾಷೆ',
    startWithDemo: 'ಡೆಮೋ ಅಂಗಡಿಯೊಂದಿಗೆ ಪ್ರಾರಂಭಿಸಿ',
    startFresh: 'ಖಾಲಿ ವ್ಯಾಪಾರದಿಂದ ಪ್ರಾರಂಭಿಸಿ',
    noAuthNote: 'ಲಾಗಿನ್ ಅಥವಾ API ಕೀ ಇಲ್ಲದೆ ತಕ್ಷಣ ಪ್ರಾರಂಭಿಸಿ.',
  },
  ta: {
    appName: 'வியாபாரவாய்ஸ்',
    tagline: 'உங்கள் குரல். உங்கள் வணிகம். உங்கள் கணக்காளர்.',
    nav: {
      dashboard: 'முகப்பு',
      voice: 'குரல்',
      transactions: 'பரிவர்த்தனைகள்',
      customers: 'வாடிக்கையாளர்கள்',
      inventory: 'சரக்கு',
      reports: 'அறிக்கைகள்',
      settings: 'அமைப்புகள்',
    },
    greeting: 'வணக்கம்',
    todaySales: 'இன்றைய விற்பனை',
    todayExpenses: 'இன்றைய செலவு',
    outstandingCredit: 'நிலுவை கடன்',
    netCashFlow: 'இன்றைய நிகர பணம்',
    estimatedProfit: 'மதிப்பிடப்பட்ட லாபம்',
    speakToVyapaarVoice: 'பேசி கணக்கு எழுதுங்கள்',
    tapToSpeak: 'மைக்கை அழுத்தி பேசுங்கள்',
    listening: 'கேட்கிறது...',
    processing: 'புரிந்துகொள்கிறது...',
    confirm: 'உறுதிப்படுத்தி சேமிக்கவும்',
    cancel: 'ரத்து செய்',
    save: 'சேமி',
    recentTransactions: 'சமீபத்திய பரிவர்த்தனைகள்',
    lowStockAlerts: 'குறைந்த சரக்கு எச்சரிக்கை',
    pendingPayments: 'கடன் பாக்கி உள்ளவர்கள்',
    quickActions: 'விரைவு செயல்கள்',
    addSale: 'விற்பனை சேர்',
    addExpense: 'செலவு சேர்',
    recordRepayment: 'கடன் வசூல்',
    addStock: 'சரக்கு சேர்',
    welcomeTitle: 'வியாபாரவாய்ஸ்-க்கு வரவேற்கிறோம்',
    welcomeSubtitle: 'பேசி விற்பனை, கடன், செலவு மற்றும் சரக்குகளை நிர்வகிக்கவும்.',
    shopNameLabel: 'கடை அல்லது வியாபாரி பெயர்',
    preferredLanguage: 'விருப்பமான மொழி',
    startWithDemo: 'டெமோ தரவுடன் தொடங்குங்கள்',
    startFresh: 'புதிய கணக்கு தொடங்குங்கள்',
    noAuthNote: 'உள்நுழைவு அல்லது API சாவி தேவையில்லை.',
  },
  te: {
    appName: 'వ్యాపారవాయిస్',
    tagline: 'మీ గొంతు. మీ వ్యాపారం. మీ అకౌంటెంట్.',
    nav: {
      dashboard: 'డాష్‌బోర్డ్',
      voice: 'వాయిస్',
      transactions: 'లావాదేవీలు',
      customers: 'కస్టమర్లు',
      inventory: 'స్టాక్',
      reports: 'నివేదికలు',
      settings: 'సెట్టింగ్‌లు',
    },
    greeting: 'నమస్కారం',
    todaySales: 'నేటి అమ్మకాలు',
    todayExpenses: 'నేటి ఖర్చులు',
    outstandingCredit: 'బాకీ క్రెడిట్',
    netCashFlow: 'నేటి నికర నగదు',
    estimatedProfit: 'అంచనా లాభం',
    speakToVyapaarVoice: 'మాట్లాడి లెక్క రాయండి',
    tapToSpeak: 'మైక్ నొక్కి మాట్లాడండి',
    listening: 'వింటోంది...',
    processing: 'అర్థం చేసుకుంటోంది...',
    confirm: 'నిర్ధారించి సేవ్ చేయండి',
    cancel: 'రద్దు చేయండి',
    save: 'సేవ్ చేయండి',
    recentTransactions: 'ఇటీవలి లావాదేవీలు',
    lowStockAlerts: 'తక్కువ స్టాక్ హెచ్చరికలు',
    pendingPayments: 'బాకీ ఉన్న కస్టమర్లు',
    quickActions: 'త్వరిత చర్యలు',
    addSale: 'అమ్మకం నమోదు',
    addExpense: 'ఖర్చు నమోదు',
    recordRepayment: 'బాకీ వసూలు',
    addStock: 'స్టాక్ జోడించు',
    welcomeTitle: 'వ్యాపారవాయిస్‌కు స్వాగతం',
    welcomeSubtitle: 'మాట్లాడుతూ అమ్మకాలు, బాకీలు, ఖర్చులు మరియు స్టాక్ నిర్వహించండి.',
    shopNameLabel: 'షాప్ లేదా వ్యాపారి పేరు',
    preferredLanguage: 'ప్రాధాన్య భాష',
    startWithDemo: 'డెమో డేటాతో ప్రారంభించండి',
    startFresh: 'ఖాళీ వ్యాపారంతో ప్రారంభించండి',
    noAuthNote: 'లాగిన్ లేదా API కీ అవసరం లేదు.',
  },
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  cash_sale: 'Cash Sale',
  upi_sale: 'UPI Sale',
  credit_sale: 'Credit Sale (Udhaar)',
  expense: 'Expense',
  repayment: 'Customer Repayment',
  inventory_purchase: 'Inventory Purchase',
};
