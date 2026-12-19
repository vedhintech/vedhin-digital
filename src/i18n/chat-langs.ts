/**
 * Shop chat box in more Indian languages, with no AI: the buyer's script tells us the language, common words
 * (price, order, payment, products, seller) in each script are mapped to the rule words the chat already knows,
 * and the replies below are fixed sentences. AI is only a last resort for questions nothing here can answer.
 */
export type ExtraLang = "mr" | "gu" | "pa" | "bn" | "ta" | "te" | "kn" | "ml";
export const EXTRA_LANGS: ExtraLang[] = ["mr", "gu", "pa", "bn", "ta", "te", "kn", "ml"];
export const LANG_NAME: Record<string, string> = { en: "English", hinglish: "Hinglish (Hindi in Latin letters)", hi: "Hindi", mr: "Marathi", gu: "Gujarati", pa: "Punjabi", bn: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam" };

/** Digits of every Indian script become 0-9. */
const DIGIT_ZEROS = [0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];
export function asciiDigits(t: string): string {
  let out = "";
  for (const ch of t) {
    const cp = ch.codePointAt(0)!;
    const z = DIGIT_ZEROS.find((b) => cp >= b && cp <= b + 9);
    out += z === undefined ? ch : String(cp - z);
  }
  return out;
}

/** Native words for the chat's rule words (price, order, pay, products, seller, hi). */
const WORDS: [RegExp, string][] = [
  // Marathi (Devanagari)
  [/किंमत|किमत|भाव/g, " price "], [/वस्तू|उत्पादने|माल/g, " products "], [/पैसे कसे|पेमेंट/g, " payment "], [/दुकानदार|मालक/g, " seller "],
  // Gujarati
  [/કિંમત|ભાવ/g, " price "], [/ઓર્ડર|ઑર્ડર/g, " order "], [/ચુકવણી|પેમેન્ટ/g, " payment "], [/વસ્તુઓ|પ્રોડક્ટ/g, " products "], [/દુકાનદાર|માલિક/g, " seller "], [/નમસ્તે|કેમ છો/g, " hi "],
  // Punjabi
  [/ਕੀਮਤ|ਮੁੱਲ|ਰੇਟ/g, " price "], [/ਆਰਡਰ/g, " order "], [/ਭੁਗਤਾਨ|ਪੇਮੈਂਟ/g, " payment "], [/ਚੀਜ਼ਾਂ|ਸਮਾਨ|ਪ੍ਰੋਡਕਟ/g, " products "], [/ਦੁਕਾਨਦਾਰ|ਮਾਲਕ/g, " seller "], [/ਸਤ ਸ੍ਰੀ ਅਕਾਲ|ਨਮਸਤੇ/g, " hi "],
  // Bengali
  [/দাম|মূল্য/g, " price "], [/অর্ডার/g, " order "], [/পেমেন্ট|টাকা দেব/g, " payment "], [/পণ্য|জিনিস|প্রোডাক্ট/g, " products "], [/দোকানদার|মালিক/g, " seller "], [/নমস্কার|হ্যালো/g, " hi "],
  // Tamil
  [/விலை/g, " price "], [/ஆர்டர்/g, " order "], [/பணம் செலுத்த|பேமெண்ட்|கட்டணம்/g, " payment "], [/பொருட்கள்|பொருள்|ப்ராடக்ட்/g, " products "], [/கடைக்காரர்|உரிமையாளர்/g, " seller "], [/வணக்கம்/g, " hi "],
  // Telugu
  [/ధర|రేటు/g, " price "], [/ఆర్డర్/g, " order "], [/చెల్లింపు|పేమెంట్/g, " payment "], [/వస్తువులు|ప్రోడక్ట్/g, " products "], [/షాపు యజమాని|యజమాని/g, " seller "], [/నమస్తే|నమస్కారం/g, " hi "],
  // Kannada
  [/ಬೆಲೆ|ದರ/g, " price "], [/ಆರ್ಡರ್/g, " order "], [/ಪಾವತಿ|ಪೇಮೆಂಟ್/g, " payment "], [/ವಸ್ತುಗಳು|ಪ್ರಾಡಕ್ಟ್/g, " products "], [/ಅಂಗಡಿ ಮಾಲೀಕ|ಮಾಲೀಕ/g, " seller "], [/ನಮಸ್ಕಾರ/g, " hi "],
  // Malayalam
  [/വില/g, " price "], [/ഓർഡർ/g, " order "], [/പണം അടയ്ക്കാൻ|പേയ്മെന്റ്/g, " payment "], [/ഉൽപ്പന്നങ്ങൾ|സാധനങ്ങൾ|പ്രോഡക്റ്റ്/g, " products "], [/കടയുടമ|ഉടമ/g, " seller "], [/നമസ്കാരം|ഹലോ/g, " hi "],
  // Rajasthani / Marwari words written in Latin or Devanagari
  [/\b(kai|kanni|kitro|kitra|kittho)\b/g, " kitna "], [/कितरो|कितरा|कांई/g, " kitna "], [/\b(khamma ghani|kem cho|ram ram)\b/g, " hi "], [/खम्मा घणी|राम राम/g, " hi "],
];
export function nativeToRules(t: string): string {
  let s = asciiDigits(t);
  for (const [re, w] of WORDS) s = s.replace(re, w);
  return s;
}

export interface ExtraStrings {
  welcome: (s: string) => string; menu: string; order: string; orderNotFound: string; seller: (l: string) => string; noSellerWa: string;
  productsHead: (s: string) => string; notFound: (q: string) => string; soldOut: string; noProducts: string;
  orderLine: (n: number, st: string, pay: string, t: string) => string; trackLine: (c: string, id: string) => string; orderLink: string; shopClosed: string;
  status: Record<string, string>; pay: Record<string, string>;
}

export const EXTRA: Record<ExtraLang, ExtraStrings> = {
  mr: {
    welcome: (s) => `${s} मध्ये आपले स्वागत आहे! मी किंमत सांगू शकतो, वस्तू दाखवू शकतो आणि तुमचा ऑर्डर तपासू शकतो.`,
    menu: "खालील बटण दाबा, किंवा वस्तूचे नाव लिहा, मी किंमत सांगेन.",
    order: "तुमचा ऑर्डर नंबर आणि ज्या फोनने ऑर्डर केला तो नंबर लिहा, उदा: 12 9876543210",
    orderNotFound: "या फोन नंबरसह हा ऑर्डर सापडला नाही. दोन्ही नंबर तपासून पुन्हा लिहा.",
    seller: (l) => `दुकानदाराशी WhatsApp वर बोला: ${l}`, noSellerWa: "दुकानाने अजून WhatsApp नंबर दिलेला नाही. संपर्क पान पहा.",
    productsHead: (s) => `${s} मधील वस्तू:`, notFound: (q) => `"${q}" सापडले नाही. आमच्याकडे हे आहे:`, soldOut: "संपले", noProducts: "दुकानदार आत्ता वस्तू जोडत आहेत. थोड्या वेळाने पहा.",
    orderLine: (n, st, p, t) => `ऑर्डर #${n}: ${st}, ${p}. एकूण ${t}.`, trackLine: (c, id) => `कुरिअर: ${c}, ट्रॅकिंग ID ${id}`, orderLink: "पूर्ण माहिती:", shopClosed: "हे दुकान सध्या ऑर्डर घेत नाही.",
    status: { placed: "ऑर्डर मिळाला", confirmed: "निश्चित", packed: "पॅक झाला", dispatched: "पाठवला", delivered: "पोहोचला", cancelled: "रद्द", returned: "परत" },
    pay: { pending: "पेमेंट बाकी", proof_uploaded: "पेमेंट तपासत आहोत", confirmed: "पेमेंट झाले", rejected: "पेमेंट मिळाले नाही", cod: "डिलिव्हरीवर रोख" },
  },
  gu: {
    welcome: (s) => `${s} માં આપનું સ્વાગત છે! હું કિંમત કહી શકું, વસ્તુઓ બતાવી શકું અને તમારો ઓર્ડર જોઈ શકું.`,
    menu: "નીચેનું બટન દબાવો, અથવા વસ્તુનું નામ લખો, હું કિંમત કહીશ.",
    order: "તમારો ઓર્ડર નંબર અને જે ફોનથી ઓર્ડર કર્યો તે નંબર લખો, જેમ કે: 12 9876543210",
    orderNotFound: "આ ફોન નંબર સાથે આ ઓર્ડર મળ્યો નહીં. બંને નંબર તપાસીને ફરી લખો.",
    seller: (l) => `દુકાનદાર સાથે WhatsApp પર વાત કરો: ${l}`, noSellerWa: "દુકાને હજી WhatsApp નંબર આપ્યો નથી. સંપર્ક પેજ જુઓ.",
    productsHead: (s) => `${s} ની વસ્તુઓ:`, notFound: (q) => `"${q}" મળ્યું નહીં. અમારી પાસે આ છે:`, soldOut: "વેચાઈ ગયું", noProducts: "દુકાનદાર હમણાં વસ્તુઓ ઉમેરી રહ્યા છે. થોડી વાર પછી જુઓ.",
    orderLine: (n, st, p, t) => `ઓર્ડર #${n}: ${st}, ${p}. કુલ ${t}.`, trackLine: (c, id) => `કુરિયર: ${c}, ટ્રેકિંગ ID ${id}`, orderLink: "પૂરી વિગત:", shopClosed: "આ દુકાન હમણાં ઓર્ડર લેતી નથી.",
    status: { placed: "ઓર્ડર મળ્યો", confirmed: "પાકો થયો", packed: "પેક થયો", dispatched: "મોકલ્યો", delivered: "પહોંચી ગયો", cancelled: "રદ", returned: "પાછો" },
    pay: { pending: "પેમેન્ટ બાકી", proof_uploaded: "પેમેન્ટ તપાસી રહ્યા છીએ", confirmed: "પેમેન્ટ થઈ ગયું", rejected: "પેમેન્ટ મળ્યું નહીં", cod: "ડિલિવરી પર રોકડ" },
  },
  pa: {
    welcome: (s) => `${s} ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ! ਮੈਂ ਕੀਮਤ ਦੱਸ ਸਕਦਾ ਹਾਂ, ਚੀਜ਼ਾਂ ਦਿਖਾ ਸਕਦਾ ਹਾਂ ਅਤੇ ਤੁਹਾਡਾ ਆਰਡਰ ਦੇਖ ਸਕਦਾ ਹਾਂ।`,
    menu: "ਹੇਠਾਂ ਬਟਨ ਦਬਾਓ, ਜਾਂ ਚੀਜ਼ ਦਾ ਨਾਮ ਲਿਖੋ, ਮੈਂ ਕੀਮਤ ਦੱਸਾਂਗਾ।",
    order: "ਆਪਣਾ ਆਰਡਰ ਨੰਬਰ ਅਤੇ ਜਿਸ ਫ਼ੋਨ ਨਾਲ ਆਰਡਰ ਕੀਤਾ ਉਹ ਨੰਬਰ ਲਿਖੋ, ਜਿਵੇਂ: 12 9876543210",
    orderNotFound: "ਇਸ ਫ਼ੋਨ ਨੰਬਰ ਨਾਲ ਇਹ ਆਰਡਰ ਨਹੀਂ ਮਿਲਿਆ। ਦੋਵੇਂ ਨੰਬਰ ਚੈੱਕ ਕਰਕੇ ਦੁਬਾਰਾ ਲਿਖੋ।",
    seller: (l) => `ਦੁਕਾਨਦਾਰ ਨਾਲ WhatsApp ਤੇ ਗੱਲ ਕਰੋ: ${l}`, noSellerWa: "ਦੁਕਾਨ ਨੇ ਅਜੇ WhatsApp ਨੰਬਰ ਨਹੀਂ ਦਿੱਤਾ। ਸੰਪਰਕ ਪੰਨਾ ਦੇਖੋ।",
    productsHead: (s) => `${s} ਦੀਆਂ ਚੀਜ਼ਾਂ:`, notFound: (q) => `"${q}" ਨਹੀਂ ਮਿਲਿਆ। ਸਾਡੇ ਕੋਲ ਇਹ ਹੈ:`, soldOut: "ਵਿਕ ਗਿਆ", noProducts: "ਦੁਕਾਨਦਾਰ ਹੁਣ ਚੀਜ਼ਾਂ ਜੋੜ ਰਹੇ ਹਨ। ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਦੇਖੋ।",
    orderLine: (n, st, p, t) => `ਆਰਡਰ #${n}: ${st}, ${p}. ਕੁੱਲ ${t}.`, trackLine: (c, id) => `ਕੋਰੀਅਰ: ${c}, ਟ੍ਰੈਕਿੰਗ ID ${id}`, orderLink: "ਪੂਰੀ ਜਾਣਕਾਰੀ:", shopClosed: "ਇਹ ਦੁਕਾਨ ਹੁਣ ਆਰਡਰ ਨਹੀਂ ਲੈ ਰਹੀ।",
    status: { placed: "ਆਰਡਰ ਮਿਲਿਆ", confirmed: "ਪੱਕਾ", packed: "ਪੈਕ ਹੋਇਆ", dispatched: "ਭੇਜ ਦਿੱਤਾ", delivered: "ਪਹੁੰਚ ਗਿਆ", cancelled: "ਰੱਦ", returned: "ਵਾਪਸ" },
    pay: { pending: "ਭੁਗਤਾਨ ਬਾਕੀ", proof_uploaded: "ਭੁਗਤਾਨ ਚੈੱਕ ਹੋ ਰਿਹਾ ਹੈ", confirmed: "ਭੁਗਤਾਨ ਹੋ ਗਿਆ", rejected: "ਭੁਗਤਾਨ ਨਹੀਂ ਮਿਲਿਆ", cod: "ਡਿਲੀਵਰੀ ਤੇ ਨਕਦ" },
  },
  bn: {
    welcome: (s) => `${s}-এ আপনাকে স্বাগত! আমি দাম বলতে পারি, জিনিস দেখাতে পারি আর আপনার অর্ডার দেখতে পারি।`,
    menu: "নিচের বোতাম টিপুন, অথবা জিনিসের নাম লিখুন, আমি দাম বলব।",
    order: "আপনার অর্ডার নম্বর আর যে ফোন থেকে অর্ডার করেছেন সেই নম্বর লিখুন, যেমন: 12 9876543210",
    orderNotFound: "এই ফোন নম্বরে এই অর্ডার পাওয়া যায়নি। দুটো নম্বর দেখে আবার লিখুন।",
    seller: (l) => `দোকানদারের সাথে WhatsApp-এ কথা বলুন: ${l}`, noSellerWa: "দোকান এখনও WhatsApp নম্বর দেয়নি। যোগাযোগ পাতা দেখুন।",
    productsHead: (s) => `${s}-এর জিনিস:`, notFound: (q) => `"${q}" পাওয়া যায়নি। আমাদের কাছে আছে:`, soldOut: "বিক্রি হয়ে গেছে", noProducts: "দোকানদার এখন জিনিস যোগ করছেন। একটু পরে দেখুন।",
    orderLine: (n, st, p, t) => `অর্ডার #${n}: ${st}, ${p}. মোট ${t}.`, trackLine: (c, id) => `কুরিয়ার: ${c}, ট্র্যাকিং ID ${id}`, orderLink: "পুরো বিবরণ:", shopClosed: "এই দোকান এখন অর্ডার নিচ্ছে না।",
    status: { placed: "অর্ডার পাওয়া গেছে", confirmed: "নিশ্চিত", packed: "প্যাক হয়েছে", dispatched: "পাঠানো হয়েছে", delivered: "পৌঁছে গেছে", cancelled: "বাতিল", returned: "ফেরত" },
    pay: { pending: "পেমেন্ট বাকি", proof_uploaded: "পেমেন্ট দেখা হচ্ছে", confirmed: "পেমেন্ট হয়ে গেছে", rejected: "পেমেন্ট পাওয়া যায়নি", cod: "ডেলিভারিতে নগদ" },
  },
  ta: {
    welcome: (s) => `${s} கடைக்கு வரவேற்கிறோம்! விலை சொல்லவும், பொருட்களைக் காட்டவும், உங்கள் ஆர்டரைப் பார்க்கவும் முடியும்.`,
    menu: "கீழே உள்ள பொத்தானை அழுத்தவும், அல்லது பொருளின் பெயரை எழுதவும், விலை சொல்கிறேன்.",
    order: "உங்கள் ஆர்டர் எண்ணையும் ஆர்டர் செய்த போன் எண்ணையும் எழுதவும், உதா: 12 9876543210",
    orderNotFound: "இந்த போன் எண்ணுடன் இந்த ஆர்டர் கிடைக்கவில்லை. இரண்டு எண்களையும் சரிபார்த்து மீண்டும் எழுதவும்.",
    seller: (l) => `கடைக்காரருடன் WhatsApp-ல் பேசுங்கள்: ${l}`, noSellerWa: "கடை இன்னும் WhatsApp எண்ணைச் சேர்க்கவில்லை. தொடர்பு பக்கத்தைப் பாருங்கள்.",
    productsHead: (s) => `${s} பொருட்கள்:`, notFound: (q) => `"${q}" கிடைக்கவில்லை. எங்களிடம் உள்ளவை:`, soldOut: "விற்றுத் தீர்ந்தது", noProducts: "கடைக்காரர் இப்போது பொருட்களைச் சேர்க்கிறார். சிறிது நேரம் கழித்துப் பாருங்கள்.",
    orderLine: (n, st, p, t) => `ஆர்டர் #${n}: ${st}, ${p}. மொத்தம் ${t}.`, trackLine: (c, id) => `கூரியர்: ${c}, டிராக்கிங் ID ${id}`, orderLink: "முழு விவரம்:", shopClosed: "இந்தக் கடை இப்போது ஆர்டர் எடுக்கவில்லை.",
    status: { placed: "ஆர்டர் கிடைத்தது", confirmed: "உறுதி", packed: "பேக் செய்யப்பட்டது", dispatched: "அனுப்பப்பட்டது", delivered: "வந்து சேர்ந்தது", cancelled: "ரத்து", returned: "திரும்பியது" },
    pay: { pending: "பணம் நிலுவையில்", proof_uploaded: "பணம் சரிபார்க்கப்படுகிறது", confirmed: "பணம் வந்தது", rejected: "பணம் கிடைக்கவில்லை", cod: "டெலிவரியில் பணம்" },
  },
  te: {
    welcome: (s) => `${s}కి స్వాగతం! నేను ధర చెప్పగలను, వస్తువులు చూపించగలను, మీ ఆర్డర్ చూడగలను.`,
    menu: "కింద బటన్ నొక్కండి, లేదా వస్తువు పేరు రాయండి, ధర చెబుతాను.",
    order: "మీ ఆర్డర్ నంబర్ మరియు ఆర్డర్ చేసిన ఫోన్ నంబర్ రాయండి, ఉదా: 12 9876543210",
    orderNotFound: "ఈ ఫోన్ నంబర్‌తో ఈ ఆర్డర్ దొరకలేదు. రెండు నంబర్లు చూసి మళ్ళీ రాయండి.",
    seller: (l) => `షాపు యజమానితో WhatsAppలో మాట్లాడండి: ${l}`, noSellerWa: "షాపు ఇంకా WhatsApp నంబర్ ఇవ్వలేదు. సంప్రదింపు పేజీ చూడండి.",
    productsHead: (s) => `${s} వస్తువులు:`, notFound: (q) => `"${q}" దొరకలేదు. మా దగ్గర ఉన్నవి:`, soldOut: "అమ్ముడైపోయింది", noProducts: "షాపు యజమాని ఇప్పుడు వస్తువులు చేరుస్తున్నారు. కొంతసేపటి తర్వాత చూడండి.",
    orderLine: (n, st, p, t) => `ఆర్డర్ #${n}: ${st}, ${p}. మొత్తం ${t}.`, trackLine: (c, id) => `కొరియర్: ${c}, ట్రాకింగ్ ID ${id}`, orderLink: "పూర్తి వివరాలు:", shopClosed: "ఈ షాపు ఇప్పుడు ఆర్డర్లు తీసుకోవడం లేదు.",
    status: { placed: "ఆర్డర్ అందింది", confirmed: "ఖరారు", packed: "ప్యాక్ అయింది", dispatched: "పంపించారు", delivered: "చేరింది", cancelled: "రద్దు", returned: "తిరిగి వచ్చింది" },
    pay: { pending: "చెల్లింపు బాకీ", proof_uploaded: "చెల్లింపు చూస్తున్నారు", confirmed: "చెల్లింపు అయింది", rejected: "చెల్లింపు అందలేదు", cod: "డెలివరీలో నగదు" },
  },
  kn: {
    welcome: (s) => `${s}ಗೆ ಸ್ವಾಗತ! ನಾನು ಬೆಲೆ ಹೇಳಬಲ್ಲೆ, ವಸ್ತುಗಳನ್ನು ತೋರಿಸಬಲ್ಲೆ ಮತ್ತು ನಿಮ್ಮ ಆರ್ಡರ್ ನೋಡಬಲ್ಲೆ.`,
    menu: "ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ, ಅಥವಾ ವಸ್ತುವಿನ ಹೆಸರು ಬರೆಯಿರಿ, ಬೆಲೆ ಹೇಳುತ್ತೇನೆ.",
    order: "ನಿಮ್ಮ ಆರ್ಡರ್ ಸಂಖ್ಯೆ ಮತ್ತು ಆರ್ಡರ್ ಮಾಡಿದ ಫೋನ್ ಸಂಖ್ಯೆ ಬರೆಯಿರಿ, ಉದಾ: 12 9876543210",
    orderNotFound: "ಈ ಫೋನ್ ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಈ ಆರ್ಡರ್ ಸಿಗಲಿಲ್ಲ. ಎರಡೂ ಸಂಖ್ಯೆ ನೋಡಿ ಮತ್ತೆ ಬರೆಯಿರಿ.",
    seller: (l) => `ಅಂಗಡಿ ಮಾಲೀಕರೊಂದಿಗೆ WhatsAppನಲ್ಲಿ ಮಾತನಾಡಿ: ${l}`, noSellerWa: "ಅಂಗಡಿ ಇನ್ನೂ WhatsApp ಸಂಖ್ಯೆ ಸೇರಿಸಿಲ್ಲ. ಸಂಪರ್ಕ ಪುಟ ನೋಡಿ.",
    productsHead: (s) => `${s} ವಸ್ತುಗಳು:`, notFound: (q) => `"${q}" ಸಿಗಲಿಲ್ಲ. ನಮ್ಮಲ್ಲಿ ಇರುವುದು:`, soldOut: "ಮಾರಾಟವಾಗಿದೆ", noProducts: "ಅಂಗಡಿ ಮಾಲೀಕರು ಈಗ ವಸ್ತುಗಳನ್ನು ಸೇರಿಸುತ್ತಿದ್ದಾರೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ನೋಡಿ.",
    orderLine: (n, st, p, t) => `ಆರ್ಡರ್ #${n}: ${st}, ${p}. ಒಟ್ಟು ${t}.`, trackLine: (c, id) => `ಕೊರಿಯರ್: ${c}, ಟ್ರ್ಯಾಕಿಂಗ್ ID ${id}`, orderLink: "ಪೂರ್ಣ ವಿವರ:", shopClosed: "ಈ ಅಂಗಡಿ ಈಗ ಆರ್ಡರ್ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿಲ್ಲ.",
    status: { placed: "ಆರ್ಡರ್ ಬಂದಿದೆ", confirmed: "ಖಚಿತ", packed: "ಪ್ಯಾಕ್ ಆಗಿದೆ", dispatched: "ಕಳುಹಿಸಲಾಗಿದೆ", delivered: "ತಲುಪಿದೆ", cancelled: "ರದ್ದು", returned: "ಹಿಂತಿರುಗಿದೆ" },
    pay: { pending: "ಪಾವತಿ ಬಾಕಿ", proof_uploaded: "ಪಾವತಿ ಪರಿಶೀಲನೆಯಲ್ಲಿ", confirmed: "ಪಾವತಿ ಆಗಿದೆ", rejected: "ಪಾವತಿ ಸಿಗಲಿಲ್ಲ", cod: "ಡೆಲಿವರಿಯಲ್ಲಿ ನಗದು" },
  },
  ml: {
    welcome: (s) => `${s}-ലേക്ക് സ്വാഗതം! എനിക്ക് വില പറയാനും സാധനങ്ങൾ കാണിക്കാനും നിങ്ങളുടെ ഓർഡർ നോക്കാനും കഴിയും.`,
    menu: "താഴെയുള്ള ബട്ടൺ അമർത്തുക, അല്ലെങ്കിൽ സാധനത്തിന്റെ പേര് എഴുതുക, വില പറയാം.",
    order: "നിങ്ങളുടെ ഓർഡർ നമ്പറും ഓർഡർ ചെയ്ത ഫോൺ നമ്പറും എഴുതുക, ഉദാ: 12 9876543210",
    orderNotFound: "ഈ ഫോൺ നമ്പറിൽ ഈ ഓർഡർ കണ്ടെത്തിയില്ല. രണ്ടു നമ്പറും നോക്കി വീണ്ടും എഴുതുക.",
    seller: (l) => `കടയുടമയുമായി WhatsApp-ൽ സംസാരിക്കുക: ${l}`, noSellerWa: "കട ഇതുവരെ WhatsApp നമ്പർ ചേർത്തിട്ടില്ല. ബന്ധപ്പെടാനുള്ള പേജ് നോക്കുക.",
    productsHead: (s) => `${s}-ലെ സാധനങ്ങൾ:`, notFound: (q) => `"${q}" കണ്ടെത്തിയില്ല. ഞങ്ങളുടെ പക്കലുള്ളത്:`, soldOut: "വിറ്റുതീർന്നു", noProducts: "കടയുടമ ഇപ്പോൾ സാധനങ്ങൾ ചേർക്കുകയാണ്. കുറച്ചു കഴിഞ്ഞ് നോക്കുക.",
    orderLine: (n, st, p, t) => `ഓർഡർ #${n}: ${st}, ${p}. ആകെ ${t}.`, trackLine: (c, id) => `കൊറിയർ: ${c}, ട്രാക്കിംഗ് ID ${id}`, orderLink: "മുഴുവൻ വിവരം:", shopClosed: "ഈ കട ഇപ്പോൾ ഓർഡർ എടുക്കുന്നില്ല.",
    status: { placed: "ഓർഡർ ലഭിച്ചു", confirmed: "ഉറപ്പായി", packed: "പാക്ക് ചെയ്തു", dispatched: "അയച്ചു", delivered: "എത്തി", cancelled: "റദ്ദാക്കി", returned: "തിരികെ" },
    pay: { pending: "പണം ബാക്കി", proof_uploaded: "പണം പരിശോധിക്കുന്നു", confirmed: "പണം ലഭിച്ചു", rejected: "പണം ലഭിച്ചില്ല", cod: "ഡെലിവറിയിൽ പണം" },
  },
};
