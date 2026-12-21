/**
 * Digital Personal Data Protection (DPDP) Act, 2023 (India) & DPDP Rules
 * Multilingual Section 5 Notice (English + 7 Eighth-Schedule Indian Languages),
 * Granular Consent Catalog (Sec 6 & 9), Data Processor Disclosure (Sec 11),
 * Retention Schedule (Sec 8(7)), and Data Principal Rights & Duties (Sec 11–15).
 */

export type DpdpNoticeLanguageCode = 'en' | 'kn' | 'hi' | 'ta' | 'te' | 'mr' | 'ml' | 'bn';

export interface DpdpNoticeTranslation {
  code: DpdpNoticeLanguageCode;
  label: string;
  nativeLabel: string;
  heading: string;
  intro: string;
  dataCollectedTitle: string;
  dataCollectedSummary: string;
  childSafetyTitle: string;
  childSafetySummary: string;
  rightsTitle: string;
  rightsSummary: string;
  withdrawalNote: string;
  grievanceNote: string;
  signupCheckboxLabel: string;
  parentalAttestationLabel: string;
}

export const DPDP_NOTICE_TRANSLATIONS: Record<DpdpNoticeLanguageCode, DpdpNoticeTranslation> = {
  en: {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    heading: 'DPDP Act, 2023 — Itemized Privacy Notice (Section 5)',
    intro:
      'Vernunt Ventures LLP (Data Fiduciary) collects only the personal data strictly necessary to provide verified family playmate discovery, kids events, daycare directory, and Vernunt Store fulfillment.',
    dataCollectedTitle: 'Personal Data & Specific Purposes',
    dataCollectedSummary:
      'Parent name, email, mobile number, and profile photo (account creation & verification); masked Aadhaar/DigiLocker status hash (adult identity verification — raw Aadhaar numbers are never shared publicly); approximate locality (1.5–2 km jittered discovery, never exact home GPS); child first name, age, and play interests (managed solely by verified adult parent).',
    childSafetyTitle: 'Children’s Data Protection (Section 9)',
    childSafetySummary:
      'Minors under 18 cannot create accounts. Verifiable Parental Consent (VPC) is mandatory before adding any child profile. Vernunt strictly prohibits behavioral monitoring, tracking, or targeted advertising directed at children.',
    rightsTitle: 'Your Statutory Rights (Sections 11–14)',
    rightsSummary:
      'You have the right to access your data summary & third-party processors, correct/update inaccurate details, withdraw consent anytime with one click, erase your child profile or entire account, file a grievance, and nominate another person (Sec 14) to exercise your rights in case of death or incapacity.',
    withdrawalNote:
      'You may withdraw any optional consent at any time from Privacy & Data Rights Center with the same ease as granting it.',
    grievanceNote:
      'Nodal Grievance / Data Protection Officer: support@vernunt.com (24-hr acknowledgment, 15-day redressal). If unresolved, you may escalate to the Data Protection Board of India (DPBI).',
    signupCheckboxLabel:
      'I have read the DPDP Act 2023 Privacy Notice and freely consent to Vernunt processing my personal data for account verification and requested platform services.',
    parentalAttestationLabel:
      'I confirm I am 18+ years old and the lawful parent/guardian of any minor child I add (Verifiable Parental Consent under DPDP Section 9).',
  },
  kn: {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    heading: 'ಡಿಪಿಡಿಪಿ ಕಾಯ್ದೆ 2023 — ಗೌಪ್ಯತಾ ಸೂಚನೆ (ವಿಭಾಗ 5)',
    intro:
      'ವೇರ್ನಂಟ್ ವೆಂಚರ್ಸ್ ಎಲ್‌ಎಲ್‌ಪಿ (ಡೇಟಾ ಫಿಡ್ಯೂಷಿಯರಿ) ಪರಿಶೀಲಿಸಿದ ಪ್ಲೇಮೇಟ್ಸ್, ಮಕ್ಕಳ ಕಾರ್ಯಕ್ರಮಗಳು, ಡೇ-ಕೇರ್ ಮತ್ತು ಸ್ಟೋರ್ ಸೇವೆಗಳಿಗೆ ಅಗತ್ಯವಿರುವ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ಸಂಗ್ರಹಿಸುತ್ತದೆ.',
    dataCollectedTitle: 'ಸಂಗ್ರಹಿಸುವ ಮಾಹಿತಿ ಮತ್ತು ಉದ್ದೇಶ',
    dataCollectedSummary:
      'ಪೋಷಕರ ಹೆಸರು, ಇಮೇಲ್, ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಮತ್ತು ಫೋಟೋ (ಖಾತೆ ಮತ್ತು ಪರಿಶೀಲನೆ); ಆಧಾರ್/ಡಿಜಿಲಾಕರ್ ಪರಿಶೀಲನೆ ಸ್ಥಿತಿ; ಅಂದಾಜು ಬಡಾವಣೆ (1.5–2 ಕಿ.ಮೀ ವ್ಯಾಪ್ತಿ, ನಿಖರ ಮನೆ ವಿಳಾಸವಲ್ಲ); ಮಗುವಿನ ಹೆಸರು, ವಯಸ್ಸು ಮತ್ತು ಆಸಕ್ತಿಗಳು (ಪೋಷಕರ ನಿಯಂತ್ರಣದಲ್ಲಿ ಮಾತ್ರ).',
    childSafetyTitle: 'ಮಕ್ಕಳ ದತ್ತಾಂಶ ರಕ್ಷಣೆ (ವಿಭಾಗ 9)',
    childSafetySummary:
      '18 ವರ್ಷದೊಳಗಿನವರು ಖಾತೆ ತೆರೆಯುವಂತಿಲ್ಲ. ಮಕ್ಕಳ ಮಾಹಿತಿಗೆ ಪೋಷಕರ ಪರಿಶೀಲಿಸಬಹುದಾದ ಒಪ್ಪಿಗೆ (VPC) ಕಡ್ಡಾಯ. ಮಕ್ಕಳ ಮೇಲೆ ಜಾಹೀರಾತು ಟ್ರ್ಯಾಕಿಂಗ್ ಅಥವಾ ವರ್ತನೆ ನಿಗಾ ಸಂಪೂರ್ಣ ನಿಷೇಧಿಸಲಾಗಿದೆ.',
    rightsTitle: 'ನಿಮ್ಮ ಕಾನೂನು ಹಕ್ಕುಗಳು (ವಿಭಾಗ 11–14)',
    rightsSummary:
      'ನಿಮ್ಮ ದತ್ತಾಂಶದ ಸಾರಾಂಶ ಪಡೆಯುವ, ತಿದ್ದುಪಡಿ ಮಾಡುವ, ಒಪ್ಪಿಗೆ ಹಿಂಪಡೆಯುವ, ಮಗುವಿನ ಅಥವಾ ಪೂರ್ಣ ಖಾತೆಯನ್ನು ಅಳಿಸುವ, ದೂರು ಸಲ್ಲಿಸುವ ಮತ್ತು ನಾಮಿನಿ (ವಿಭಾಗ 14) ನೇಮಿಸುವ ಹಕ್ಕು ನಿಮಗಿದೆ.',
    withdrawalNote:
      'ಯಾವುದೇ ಐಚ್ಛಿಕ ಒಪ್ಪಿಗೆಯನ್ನು ಗೌಪ್ಯತಾ ಕೇಂದ್ರದಿಂದ ಒಂದೇ ಕ್ಲಿಕ್‌ನಲ್ಲಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಹಿಂಪಡೆಯಬಹುದು.',
    grievanceNote:
      'ಕುಂದುಕೊರತೆ ಅಧಿಕಾರಿ: support@vernunt.com (24 ಗಂಟೆಗಳಲ್ಲಿ ಸ್ವೀಕೃತಿ, 15 ದಿನಗಳಲ್ಲಿ ಪರಿಹಾರ). ಪರಿಹಾರವಾಗದಿದ್ದರೆ ಭಾರತೀಯ ದತ್ತಾಂಶ ಸಂರಕ್ಷಣಾ ಮಂಡಳಿಗೆ (DPBI) ದೂರು ಸಲ್ಲಿಸಬಹುದು.',
    signupCheckboxLabel:
      'ನಾನು ಡಿಪಿಡಿಪಿ ಕಾಯ್ದೆ 2023 ಗೌಪ್ಯತಾ ಸೂಚನೆಯನ್ನು ಓದಿದ್ದೇನೆ ಮತ್ತು ಖಾತೆ ಹಾಗೂ ಸೇವೆಗಳಿಗಾಗಿ ನನ್ನ ಮಾಹಿತಿ ಸಂಸ್ಕರಿಸಲು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.',
    parentalAttestationLabel:
      'ನನಗೆ 18+ ವರ್ಷ ವಯಸ್ಸಾಗಿದೆ ಮತ್ತು ನಾನು ಸೇರಿಸುವ ಮಗುವಿನ ಕಾನೂನುಬದ್ಧ ಪೋಷಕ/ಪಾಲಕನಾಗಿದ್ದೇನೆ (ವಿಭಾಗ 9 ಒಪ್ಪಿಗೆ).',
  },
  hi: {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    heading: 'डीपीडीपी अधिनियम 2023 — गोपनीयता सूचना (धारा 5)',
    intro:
      'वर्नंट वेंचर्स एलएलपी (डेटा फ़िड्यूशियरी) केवल वही व्यक्तिगत डेटा एकत्र करता है जो सत्यापित प्लेमेट्स, बच्चों के कार्यक्रमों, डे-केयर और स्टोर सेवाओं के लिए आवश्यक है।',
    dataCollectedTitle: 'व्यक्तिगत डेटा और विशिष्ट उद्देश्य',
    dataCollectedSummary:
      'अभिभावक का नाम, ईमेल, मोबाइल नंबर व फोटो (खाता व सत्यापन); आधार/डिजिलॉकर सत्यापन स्थिति; अनुमानित क्षेत्र (1.5–2 किमी दायरा, सटीक घर का पता नहीं); बच्चे का नाम, आयु व रुचियाँ (केवल अभिभावक के नियंत्रण में)।',
    childSafetyTitle: 'बच्चों के डेटा की सुरक्षा (धारा 9)',
    childSafetySummary:
      '18 वर्ष से कम उम्र के बच्चे स्वयं खाता नहीं बना सकते। बच्चे की प्रोफ़ाइल के लिए सत्यापित अभिभावक सहमति (VPC) अनिवार्य है। बच्चों पर व्यवहारिक ट्रैकिंग या लक्षित विज्ञापन पूर्णतः प्रतिबंधित है।',
    rightsTitle: 'आपके वैधानिक अधिकार (धारा 11–14)',
    rightsSummary:
      'आपको डेटा सारांश व प्रोसेसर सूची देखने, सुधार करने, एक क्लिक में सहमति वापस लेने, डेटा/खाता मिटाने, शिकायत दर्ज करने और नामित व्यक्ति (धारा 14) नियुक्त करने का अधिकार है।',
    withdrawalNote:
      'आप गोपनीयता एवं डेटा अधिकार केंद्र से किसी भी वैकल्पिक सहमति को उतनी ही आसानी से वापस ले सकते हैं जितनी आसानी से दी गई थी।',
    grievanceNote:
      'शिकायत अधिकारी: support@vernunt.com (24 घंटे में पावती, 15 दिन में समाधान)। असंतुष्ट होने पर भारतीय डेटा संरक्षण बोर्ड (DPBI) में शिकायत की जा सकती है।',
    signupCheckboxLabel:
      'मैंने डीपीडीपी अधिनियम 2023 गोपनीयता सूचना पढ़ ली है और खाते व सेवाओं के लिए अपने डेटा के प्रसंस्करण की सहमति देता/देती हूँ।',
    parentalAttestationLabel:
      'मैं पुष्टि करता/करती हूँ कि मेरी आयु 18+ वर्ष है और मैं जोड़े जाने वाले बच्चे का कानूनी माता-पिता/अभिभावक हूँ (धारा 9)।',
  },
  ta: {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    heading: 'DPDP சட்டம் 2023 — தனியுரிமை அறிவிப்பு (பிரிவு 5)',
    intro:
      'வெர்னண்ட் வென்ச்சர்ஸ் LLP சரிபார்க்கப்பட்ட விளையாட்டு தோழர்கள், குழந்தைகள் நிகழ்வுகள், டே-கேர் மற்றும் ஸ்டோர் சேவைகளுக்குத் தேவையான தரவை மட்டுமே சேகரிக்கிறது.',
    dataCollectedTitle: 'தனிப்பட்ட தரவு & நோக்கம்',
    dataCollectedSummary:
      'பெற்றோர் பெயர், மின்னஞ்சல், கைபேசி எண், புகைப்படம் (கணக்கு & சரிபார்ப்பு); ஆதார்/டிஜிலாக்கர் சரிபார்ப்பு நிலை; தோராயமான பகுதி (துல்லியமான வீட்டு முகவரி அல்ல); குழந்தையின் பெயர், வயது, ஆர்வங்கள்.',
    childSafetyTitle: 'குழந்தைகள் தரவு பாதுகாப்பு (பிரிவு 9)',
    childSafetySummary:
      '18 வயதிற்குட்பட்டவர்கள் கணக்கு தொடங்க முடியாது. பெற்றோரின் சரிபார்க்கப்பட்ட ஒப்புதல் (VPC) கட்டாயம். குழந்தைகளை இலக்காகக் கொண்ட விளம்பரங்கள் அல்லது கண்காணிப்பு முற்றிலும் தடைசெய்யப்பட்டுள்ளது.',
    rightsTitle: 'உங்கள் சட்ட உரிமைகள் (பிரிவு 11–14)',
    rightsSummary:
      'தரவு அணுகல், திருத்தம், ஒப்புதல் திரும்பப் பெறுதல், கணக்கு/குழந்தை தரவு நீக்கம், புகார் தீர்வு மற்றும் நியமனதாரர் (பிரிவு 14) நியமிக்கும் உரிமை உங்களுக்கு உள்ளது.',
    withdrawalNote:
      'எந்தவொரு விருப்ப ஒப்புதலையும் தனியுரிமை மையத்தில் ஒரு கிளிக்கில் எப்போது வேண்டுமானாலும் திரும்பப் பெறலாம்.',
    grievanceNote:
      'குறைதீர் அதிகாரி: support@vernunt.com (24 மணி நேரத்தில் ஒப்புகை, 15 நாட்களில் தீர்வு). இந்திய தரவு பாதுகாப்பு வாரியத்திலும் (DPBI) முறையிடலாம்.',
    signupCheckboxLabel:
      'DPDP சட்டம் 2023 தனியுரிமை அறிவிப்பைப் படித்து, கணக்கு மற்றும் சேவைகளுக்காக என் தரவைச் செயலாக்க ஒப்புக்கொள்கிறேன்.',
    parentalAttestationLabel:
      'நான் 18+ வயதுடையவர் மற்றும் சேர்க்கும் குழந்தையின் சட்டப்பூர்வ பெற்றோர்/பாதுகாவலர் என்பதை உறுதிப்படுத்துகிறேன் (பிரிவு 9).',
  },
  te: {
    code: 'te',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    heading: 'DPDP చట్టం 2023 — గోప్యతా నోటీసు (సెక్షన్ 5)',
    intro:
      'వెర్నంట్ వెంచర్స్ ఎల్ఎల్‌పి ధృవీకరించబడిన ప్లేమేట్స్, పిల్లల ఈవెంట్లు, డే-కేర్ మరియు స్టోర్ సేవలకు అవసరమైన వ్యక్తిగత డేటాను మాత్రమే సేకరిస్తుంది.',
    dataCollectedTitle: 'వ్యక్తిగత డేటా & ఉద్దేశ్యం',
    dataCollectedSummary:
      'తల్లిదండ్రుల పేరు, ఇమెయిల్, మొబైల్ నంబర్ & ఫోటో; ఆధార్/డిజిలాకర్ ధృవీకరణ స్థితి; అంచనా ప్రాంతం (ఖచ్చితమైన ఇంటి చిరునామా కాదు); పిల్లల పేరు, వయస్సు & ఆసక్తులు.',
    childSafetyTitle: 'పిల్లల డేటా రక్షణ (సెక్షన్ 9)',
    childSafetySummary:
      '18 ఏళ్లలోపు పిల్లలు ఖాతా సృష్టించలేరు. తల్లిదండ్రుల ధృవీకరించబడిన సమ్మతి (VPC) తప్పనిసరి. పిల్లలపై ప్రవర్తనా ట్రాకింగ్ లేదా లక్ష్య ప్రకటనలు పూర్తిగా నిషేధించబడ్డాయి.',
    rightsTitle: 'మీ చట్టపరమైన హక్కులు (సెక్షన్ 11–14)',
    rightsSummary:
      'డేటా సారాంశం చూడటం, సవరణ, సమ్మతి ఉపసంహరణ, డేటా/ఖాతా తొలగింపు, ఫిర్యాదు పరిష్కారం మరియు నామినీ నియామకం (సెక్షన్ 14) హక్కులు మీకు ఉన్నాయి.',
    withdrawalNote:
      'ఏదైనా ఐచ్ఛిక సమ్మతిని ప్రైవసీ సెంటర్ నుండి ఒక్క క్లిక్‌తో ఎప్పుడైనా ఉపసంహరించుకోవచ్చు.',
    grievanceNote:
      'ఫిర్యాదు అధికారి: support@vernunt.com (24 గంటల్లో నిర్ధారణ, 15 రోజుల్లో పరిష్కారం). పరిష్కారం కాకపోతే భారత డేటా ప్రొటెక్షన్ బోర్డు (DPBI)ని సంప్రదించవచ్చు.',
    signupCheckboxLabel:
      'నేను DPDP చట్టం 2023 గోప్యతా నోటీసును చదివాను మరియు ఖాతా & సేవల కోసం నా డేటా ప్రాసెసింగ్‌కు సమ్మతిస్తున్నాను.',
    parentalAttestationLabel:
      'నాకు 18+ సంవత్సరాలు ఉన్నాయని మరియు నేను చేర్చే పిల్లలకు చట్టబద్ధమైన తల్లిదండ్రులు/సంరక్షకుడినని ధృవీకరిస్తున్నాను (సెక్షన్ 9).',
  },
  mr: {
    code: 'mr',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    heading: 'DPDP कायदा 2023 — गोपनीयता सूचना (कलम 5)',
    intro:
      'व्हर्नंट व्हेंचर्स एलएलपी केवळ सत्यापित प्लेमेट्स, मुलांचे कार्यक्रम, डे-केअर आणि स्टोअर सेवांसाठी आवश्यक वैयक्तिक माहिती संकलित करते.',
    dataCollectedTitle: 'वैयक्तिक माहिती व उद्देश',
    dataCollectedSummary:
      'पालकांचे नाव, ईमेल, मोबाईल क्रमांक व फोटो; आधार/डिजिलॉकर पडताळणी स्थिती; अंदाजे परिसर (अचूक घराचा पत्ता नाही); मुलाचे नाव, वय व आवडी.',
    childSafetyTitle: 'मुलांच्या डेटाचे संरक्षण (कलम 9)',
    childSafetySummary:
      '18 वर्षांखालील मुले खाते तयार करू शकत नाहीत. पालकांची सत्यापित संमती (VPC) अनिवार्य आहे. मुलांवर ट्रॅकिंग किंवा लक्ष्यित जाहिराती पूर्णपणे प्रतिबंधित आहेत.',
    rightsTitle: 'तुमचे वैधानिक हक्क (कलम 11–14)',
    rightsSummary:
      'डेटा प्रवेश, दुरुस्ती, संमती मागे घेणे, खाते/डेटा हटवणे, तक्रार निवारण आणि नामनिर्देशित व्यक्ती (कलम 14) नेमण्याचा अधिकार तुम्हाला आहे.',
    withdrawalNote:
      'गोपनीयता केंद्रातून तुम्ही कोणतीही ऐच्छिक संमती एका क्लिकवर केव्हाही मागे घेऊ शकता.',
    grievanceNote:
      'तक्रार निवारण अधिकारी: support@vernunt.com (24 तासांत पोचपावती, 15 दिवसांत निवारण). त्यानंतर भारतीय डेटा संरक्षण मंडळाकडे (DPBI) तक्रार करता येते.',
    signupCheckboxLabel:
      'मी DPDP कायदा 2023 गोपनीयता सूचना वाचली आहे आणि खाते व सेवांसाठी माझ्या डेटाच्या प्रक्रियेस संमती देतो/देते.',
    parentalAttestationLabel:
      'मी 18+ वर्षांचा/ची आहे आणि मी जोडत असलेल्या मुलाचा कायदेशीर पालक आहे याची पुष्टी करतो/करते (कलम 9).',
  },
  ml: {
    code: 'ml',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    heading: 'DPDP നിയമം 2023 — സ്വകാര്യതാ അറിയിപ്പ് (വകുപ്പ് 5)',
    intro:
      'വെർനന്റ് വെഞ്ചേഴ്‌സ് എൽഎൽപി പരിശോധിച്ച പ്ലേമേറ്റ്‌സ്, കുട്ടികളുടെ ഇവന്റുകൾ, ഡേ-കെയർ, സ്റ്റോർ സേവനങ്ങൾ എന്നിവയ്ക്ക് ആവശ്യമായ വ്യക്തിഗത വിവരങ്ങൾ മാത്രമേ ശേഖരിക്കൂ.',
    dataCollectedTitle: 'വ്യക്തിഗത വിവരങ്ങളും ഉദ്ദേശ്യവും',
    dataCollectedSummary:
      'രക്ഷിതാവിന്റെ പേര്, ഇമെയിൽ, മൊബൈൽ നമ്പർ, ഫോട്ടോ; ആധാർ/ഡിജിലോക്കർ പരിശോധനാ നില; ഏകദേശ പ്രദേശം (കൃത്യമായ വീട്ടുപേരല്ല); കുട്ടിയുടെ പേര്, പ്രായം, താൽപ്പര്യങ്ങൾ.',
    childSafetyTitle: 'കുട്ടികളുടെ ഡാറ്റ സംരക്ഷണം (വകുപ്പ് 9)',
    childSafetySummary:
      '18 വയസ്സിന് താഴെയുള്ളവർക്ക് അക്കൗണ്ട് തുടങ്ങാനാവില്ല. രക്ഷിതാവിന്റെ പരിശോധിക്കാവുന്ന സമ്മതം (VPC) നിർബന്ധമാണ്. കുട്ടികൾക്കെതിരായ ട്രാക്കിംഗും പരസ്യങ്ങളും പൂർണമായും നിരോധിച്ചിരിക്കുന്നു.',
    rightsTitle: 'നിങ്ങളുടെ നിയമപരമായ അവകാശങ്ങൾ (വകുപ്പ് 11–14)',
    rightsSummary:
      'ഡാറ്റ കാണാനും തിരുത്താനും സമ്മതം പിൻവലിക്കാനും അക്കൗണ്ട്/കുട്ടിയുടെ പ്രൊഫൈൽ നീക്കം ചെയ്യാനും പരാതി നൽകാനും നോമിനിയെ (വകുപ്പ് 14) നിയമിക്കാനും നിങ്ങൾക്ക് അവകാശമുണ്ട്.',
    withdrawalNote:
      'ഏത് ഐച്ഛിക സമ്മതവും പ്രൈവസി സെന്ററിൽ നിന്ന് ഒരൊറ്റ ക്ലിക്കിൽ എപ്പോൾ വേണമെങ്കിലും പിൻവലിക്കാം.',
    grievanceNote:
      'പരാതി പരിഹാര ഓഫീസർ: support@vernunt.com (24 മണിക്കൂറിനുള്ളിൽ അറിയിപ്പ്, 15 ദിവസത്തിനുള്ളിൽ പരിഹാരം). തുടർന്ന് ഡാറ്റാ പ്രൊട്ടക്ഷൻ ബോർഡ് ഓഫ് ഇന്ത്യയെ (DPBI) സമീപിക്കാം.',
    signupCheckboxLabel:
      'DPDP നിയമം 2023 സ്വകാര്യതാ അറിയിപ്പ് വായിക്കുകയും അക്കൗണ്ടിനും സേവനങ്ങൾക്കുമായി എന്റെ ഡാറ്റ പ്രോസസ്സ് ചെയ്യാൻ സമ്മതിക്കുകയും ചെയ്യുന്നു.',
    parentalAttestationLabel:
      'എനിക്ക് 18+ വയസ്സുണ്ടെന്നും ഞാൻ ചേർക്കുന്ന കുട്ടിയുടെ നിയമപരമായ രക്ഷിതാവാണെന്നും സ്ഥിരീകരിക്കുന്നു (വകുപ്പ് 9).',
  },
  bn: {
    code: 'bn',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    heading: 'DPDP আইন 2023 — গোপনীয়তা বিজ্ঞপ্তি (ধারা 5)',
    intro:
      'ভার্নান্ট ভেঞ্চারস এলএলপি যাচাইকৃত প্লেমেট, শিশুদের ইভেন্ট, ডে-কেয়ার ও স্টোর পরিষেবার জন্য শুধুমাত্র প্রয়োজনীয় ব্যক্তিগত তথ্য সংগ্রহ করে।',
    dataCollectedTitle: 'ব্যক্তিগত তথ্য ও নির্দিষ্ট উদ্দেশ্য',
    dataCollectedSummary:
      'অভিভাবকের নাম, ইমেল, মোবাইল নম্বর ও ছবি; আধার/ডিজিলকার যাচাইকরণ স্থিতি; আনুমানিক এলাকা (সঠিক বাড়ির ঠিকানা নয়); শিশুর নাম, বয়স ও আগ্রহ।',
    childSafetyTitle: 'শিশুদের ডেটা সুরক্ষা (ধারা 9)',
    childSafetySummary:
      '18 বছরের কম বয়সীরা অ্যাকাউন্ট তৈরি করতে পারবে না। অভিভাবকের যাচাইযোগ্য সম্মতি (VPC) বাধ্যতামূলক। শিশুদের উপর আচরণগত ট্র্যাকিং বা লক্ষ্যযুক্ত বিজ্ঞাপন সম্পূর্ণ নিষিদ্ধ।',
    rightsTitle: 'আপনার বিধিবদ্ধ অধিকার (ধারা 11–14)',
    rightsSummary:
      'ডেটা অ্যাক্সেস, সংশোধন, এক ক্লিকে সম্মতি প্রত্যাহার, অ্যাকাউন্ট/শিশুর তথ্য মুছে ফেলা, অভিযোগ দায়ের এবং নমিনি নিয়োগের (ধারা 14) অধিকার আপনার আছে।',
    withdrawalNote:
      'যেকোনো ঐচ্ছিক সম্মতি গোপনীয়তা কেন্দ্র থেকে এক ক্লিকেই যেকোনো সময় প্রত্যাহার করা যাবে।',
    grievanceNote:
      'অভিযোগ কর্মকর্তা: support@vernunt.com (24 ঘণ্টায় প্রাপ্তিস্বীকার, 15 দিনে নিষ্পত্তি)। প্রয়োজনে ভারতের ডেটা প্রোটেকশন বোর্ডে (DPBI) অভিযোগ করা যাবে।',
    signupCheckboxLabel:
      'আমি DPDP আইন 2023 গোপনীয়তা বিজ্ঞপ্তি পড়েছি এবং অ্যাকাউন্ট ও পরিষেবার জন্য আমার তথ্য প্রক্রিয়াকরণে সম্মতি দিচ্ছি।',
    parentalAttestationLabel:
      'আমি নিশ্চিত করছি যে আমার বয়স 18+ এবং আমি যোগ করা শিশুর বৈধ পিতা-মাতা/অভিভাবক (ধারা 9)।',
  },
};

export interface DpdpDataItemSpec {
  category: string;
  fields: string;
  purpose: string;
  legalBasis: string;
  retention: string;
}

export const DPDP_ITEMIZED_DATA_INVENTORY: DpdpDataItemSpec[] = [
  {
    category: 'Parent / Guardian Account',
    fields: 'Full name, email address, mobile number, profile photo, hashed password',
    purpose: 'Account creation, OTP sign-in, parent-to-parent trust, and safety accountability',
    legalBasis: 'Explicit Consent (Sec 6) & Contractual Service Fulfillment',
    retention: 'Active account lifetime; auto-erased within 48h of deletion or 3 years of inactivity (Sec 8(7))',
  },
  {
    category: 'Identity & KYC Verification',
    fields: 'Masked Aadhaar (last 4 digits only) / DigiLocker match status & uploaded KYC document',
    purpose: 'Preventing impersonation and keeping community playdates safe for families',
    legalBasis: 'Explicit Consent (Sec 6) & Child Safety Safeguards (Sec 9)',
    retention: 'Verification status retained while active; raw document purged upon account erasure',
  },
  {
    category: 'Dependent Child Profile (Under 18)',
    fields: 'Child first name/nickname, age band, play interests, grade level',
    purpose: 'Age-appropriate playmate matching & kids workshop recommendations',
    legalBasis: 'Verifiable Parental Consent (Sec 9(1)); Zero behavioral tracking/ads (Sec 9(3))',
    retention: 'Under parent custody; immediately erasable anytime via Child Profile Deletion',
  },
  {
    category: 'Approximate Locality',
    fields: 'Neighbourhood label & 1.5–2 km mathematically fuzzed coordinates (never exact residential GPS)',
    purpose: 'Showing nearby verified families, parks, events, and daycare centers',
    legalBasis: 'Explicit Consent (Sec 6); can be set to HIDDEN anytime',
    retention: 'Replaced when locality changes; purged on account deletion',
  },
  {
    category: 'Orders, Event Tickets & Billing',
    fields: 'Shipping address (Store only), order items, UPI/Razorpay payment reference, QR pass ID',
    purpose: 'Courier delivery, ticket check-in, tax invoices, and refunds',
    legalBasis: 'Certain Legitimate Uses (Sec 7) & Statutory Tax/Accounting Compliance',
    retention: 'Transaction invoices retained strictly as mandated by Indian GST/accounting law',
  },
];

export interface DpdpProcessorDisclosure {
  name: string;
  role: string;
  dataShared: string;
  purpose: string;
  safeguard: string;
}

export const DPDP_DATA_PROCESSORS: DpdpProcessorDisclosure[] = [
  {
    name: 'Google Cloud Platform (Cloud Database & Auth)',
    role: 'Cloud Database & Authentication Data Processor',
    dataShared: 'Account profile metadata, encrypted session tokens, bookings, and consent records',
    purpose: 'Secure cloud authentication and persistent database storage',
    safeguard: 'Encrypted in transit (TLS 1.3) and at rest (AES-256) with strict access security rules',
  },
  {
    name: 'Razorpay Software Pvt. Ltd.',
    role: 'RBI-Licensed Payment Aggregator',
    dataShared: 'Order amount, payer email/phone (only when initiating a paid Store or Event checkout)',
    purpose: 'Processing UPI, Google Pay, Card, and NetBanking payments & refunds',
    safeguard: 'PCI-DSS Level 1 compliant; Vernunt never stores raw card numbers or UPI PINs',
  },
  {
    name: 'Shiprocket / Verified Courier Partners',
    role: 'Logistics & Fulfillment Processor',
    dataShared: 'Recipient name, delivery phone, and shipping address (Vernunt Store physical orders only)',
    purpose: 'Delivering physical Vernunt Store purchases and shipment tracking',
    safeguard: 'Shared strictly per physical order; never shared for playmates or child profiles',
  },
  {
    name: 'Vernunt Transactional Mail Gateway',
    role: 'Email Delivery Processor',
    dataShared: 'Parent email address & transactional notification text (OTP, KYC status, QR tickets)',
    purpose: 'Delivering essential account security OTPs, receipts, and user-opted alerts',
    safeguard: 'Zero third-party ad pixels; 1-click unsubscribe for all non-essential mailers',
  },
];

export interface DpdpConsentPurposeOption {
  consentType:
    | 'DPDP_PRIVACY'
    | 'VERIFIABLE_PARENTAL_CONSENT'
    | 'PLAYMATE_DISCOVERY'
    | 'PARENT_ML_MATCHING'
    | 'COOKIE_FUNCTIONAL'
    | 'COOKIE_ANALYTICS'
    | 'EVENT_ALERTS'
    | 'MARKETING_EMAIL';
  title: string;
  sectionRef: string;
  description: string;
  required: boolean;
  defaultGranted: boolean;
}

export const DPDP_CONSENT_PURPOSES: DpdpConsentPurposeOption[] = [
  {
    consentType: 'DPDP_PRIVACY',
    title: 'Core Account & Safety Processing',
    sectionRef: 'DPDP Sec 5 & 6',
    description: 'Essential authentication, OTP security, and adult parent profile operation.',
    required: true,
    defaultGranted: true,
  },
  {
    consentType: 'VERIFIABLE_PARENTAL_CONSENT',
    title: 'Verifiable Parental Consent for Child Profile',
    sectionRef: 'DPDP Sec 9(1)',
    description: 'Adult guardian attestation authorizing child age/interest matching with zero tracking or ads.',
    required: false,
    defaultGranted: false,
  },
  {
    consentType: 'PLAYMATE_DISCOVERY',
    title: 'Neighborhood Playmate Radar Visibility',
    sectionRef: 'DPDP Sec 6(1)',
    description: 'Allows verified neighborhood parents to see approximate locality (~1.5 km) and play interests. OFF = Private.',
    required: false,
    defaultGranted: false,
  },
  {
    consentType: 'PARENT_ML_MATCHING',
    title: 'Adult-Only Adaptive Match Ranking',
    sectionRef: 'DPDP Sec 6 & 9(3)',
    description: 'Optional adult preference weighting for playmate discovery. Never profiles or tracks minors.',
    required: false,
    defaultGranted: false,
  },
  {
    consentType: 'COOKIE_FUNCTIONAL',
    title: 'Functional & Locality Preferences',
    sectionRef: 'DPDP Sec 6(1)',
    description: 'Remembers your selected Bengaluru locality filter, preferred language, and cart items.',
    required: false,
    defaultGranted: false,
  },
  {
    consentType: 'COOKIE_ANALYTICS',
    title: 'Aggregated Performance Diagnostics',
    sectionRef: 'DPDP Sec 6(1)',
    description: 'Anonymized page speed metrics with zero IP retention or cross-site tracking.',
    required: false,
    defaultGranted: false,
  },
  {
    consentType: 'EVENT_ALERTS',
    title: 'Local Kids Events & Workshop Alerts',
    sectionRef: 'DPDP Sec 6(1)',
    description: 'Optional email notifications for weekend workshops and family activities near you.',
    required: false,
    defaultGranted: false,
  },
  {
    consentType: 'MARKETING_EMAIL',
    title: 'Vernunt Store Offers & Promotions',
    sectionRef: 'DPDP Sec 6(1)',
    description: 'Optional promotional discounts on Montessori toys and organic kids essentials.',
    required: false,
    defaultGranted: false,
  },
];

export const DPDP_DATA_PRINCIPAL_DUTIES: string[] = [
  'Comply with all applicable Indian laws while exercising rights under the DPDP Act, 2023 (Section 15(a)).',
  'Do not impersonate another parent, child, or legal guardian while providing personal data (Section 15(b)).',
  'Do not suppress material safety or guardianship facts when verifying identity or creating family profiles (Section 15(c)).',
  'Do not register false or frivolous grievances or complaints with Vernunt or the Data Protection Board of India (Section 15(d)).',
  'Furnish only verifiably authentic information when requesting data correction or erasure (Section 15(e)).',
];

export const DPDP_DPO_CONTACT = {
  designation: 'Nodal Grievance & Data Protection Officer (India)',
  organization: 'Vernunt Ventures LLP',
  email: 'support@vernunt.com',
  privacyEmail: 'support@vernunt.com',
  safetyEmail: 'support@vernunt.com',
  phone: '+91 88670 67531',
  address: 'Vernunt Ventures LLP, Ground Floor, 7th Main, Narayana Nagar 2nd Block, BENGALURU, 560062',
  acknowledgmentSla: 'Within 24 hours',
  redressalSla: 'Within 15 days (24 hours for child safety takedowns)',
  dpbiNote:
    'If your grievance is not satisfactorily resolved within the statutory timeline, you have the right under Section 13 & Section 27 of the DPDP Act, 2023 to file a complaint with the Data Protection Board of India (DPBI).',
};
