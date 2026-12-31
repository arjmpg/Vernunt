import { CommunityEvent } from '../types.ts';

export type GatheringSubCategory = 'all' | 'event' | 'activity' | 'classes';

export interface SubCategoryMeta {
  key: 'event' | 'activity' | 'classes';
  label: string;
  shortLabel: string;
  badgeText: string;
  tagline: string;
  description: string;
  examples: string[];
  emoji: string;
  iconName: string;
  colorScheme: {
    bg: string;
    text: string;
    border: string;
    badgeBg: string;
    badgeText: string;
    activeTab: string;
    ring: string;
    gradient: string;
  };
}

export const GATHERING_SUBCATEGORIES: Record<'event' | 'activity' | 'classes', SubCategoryMeta> = {
  event: {
    key: 'event',
    label: 'Events (1–7 Days)',
    shortLabel: 'Events',
    badgeText: '🎪 Event (1–7 Days)',
    tagline: 'Short-term experiences lasting 1 to 7 days',
    description: 'Short-term events like 1 to 7 days — weekend family popups, carnivals, puppet shows, storytelling, festivals, exhibitions and celebratory community gatherings.',
    examples: ['Weekend Carnivals', 'Puppet Shows', 'Folk Festivals', 'Storytelling Circles', 'Exhibitions & Fairs'],
    emoji: '🎪',
    iconName: 'Sparkles',
    colorScheme: {
      bg: 'bg-orange-50',
      text: 'text-orange-700',
      border: 'border-orange-200',
      badgeBg: 'bg-orange-500/10',
      badgeText: 'text-orange-700',
      activeTab: 'bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-500/25',
      ring: 'ring-orange-500',
      gradient: 'from-orange-500 to-amber-600'
    }
  },
  activity: {
    key: 'activity',
    label: 'Activities (Sports & Camps)',
    shortLabel: 'Activities',
    badgeText: '🏊 Activity (Sports/Camp)',
    tagline: 'Swimming, chess, sports drills & summer camps',
    description: 'Recreational activities and camps — swimming, chess, soccer, sports agility drills, summer camps, outdoor nature walks and multi-day adventure workshops.',
    examples: ['Swimming Camps', 'Chess Tournaments', 'Football & Agility', 'Summer Camps', 'Nature Adventures'],
    emoji: '🏊',
    iconName: 'Compass',
    colorScheme: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      border: 'border-emerald-200',
      badgeBg: 'bg-emerald-500/10',
      badgeText: 'text-emerald-700',
      activeTab: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/25',
      ring: 'ring-emerald-500',
      gradient: 'from-emerald-500 to-teal-600'
    }
  },
  classes: {
    key: 'classes',
    label: 'Classes (Permanent & Tuition)',
    shortLabel: 'Classes',
    badgeText: '🎓 Permanent Class',
    tagline: 'Permanent classes like music, tuition & academies',
    description: 'Permanent, regular & ongoing classes — music lessons, school tuition, academic coaching, robotics academies, pottery studios, dance and martial arts.',
    examples: ['Music & Vocal Lessons', 'Math & Science Tuition', 'Robotics Academy', 'Pottery & Clay Studio', 'Dance & Martial Arts'],
    emoji: '🎓',
    iconName: 'BookOpen',
    colorScheme: {
      bg: 'bg-purple-50',
      text: 'text-purple-700',
      border: 'border-purple-200',
      badgeBg: 'bg-purple-500/10',
      badgeText: 'text-purple-700',
      activeTab: 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/25',
      ring: 'ring-purple-500',
      gradient: 'from-purple-500 to-indigo-600'
    }
  }
};

export interface SportsCourtCategoryMeta {
  sportType: NonNullable<CommunityEvent['courtDetails']>['sportType'];
  label: string;
  shortLabel: string;
  emoji: string;
  subTypes: string[];
  defaultSurfaces: string[];
  defaultMaxPlayers: number;
  defaultHourlyRate: number;
  defaultSlotMinutes: 30 | 60 | 90 | 120;
  defaultAmenities: string[];
  defaultEquipmentNote: string;
  defaultRule: string;
  defaultPhotoUrl: string;
}

export const SPORTS_COURT_CATEGORIES: SportsCourtCategoryMeta[] = [
  {
    sportType: 'Tennis',
    label: 'Tennis Court',
    shortLabel: 'Tennis',
    emoji: '🎾',
    subTypes: ['Hard Court (Synthetic)', 'Clay Court', 'Grass Court', 'Indoor Acrylic Court', 'Mini / Kids Tennis Court'],
    defaultSurfaces: ['Acrylic Hard', 'Red Clay', 'Synthetic Turf', 'Natural Grass'],
    defaultMaxPlayers: 4,
    defaultHourlyRate: 600,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Drinking Water', 'Seating / Gallery', 'Equipment Rental'],
    defaultEquipmentNote: 'Tennis rackets ₹100/hr, tube of 3 balls ₹150',
    defaultRule: 'Non-marking tennis shoes mandatory. Reach 10 minutes before your slot.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Football / Turf',
    label: 'Football Court / Turf',
    shortLabel: 'Football',
    emoji: '⚽',
    subTypes: ['5-a-Side Turf', '6-a-Side Turf', '7-a-Side Turf', '9-a-Side Turf', '11-a-Side Ground', 'Futsal Indoor Court', 'Kids Mini Turf'],
    defaultSurfaces: ['FIFA Synthetic Turf', 'Artificial Grass', 'Natural Grass', 'Indoor Futsal Mat'],
    defaultMaxPlayers: 14,
    defaultHourlyRate: 1400,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Changing Room', 'Drinking Water', 'Seating / Gallery', 'First Aid Kit'],
    defaultEquipmentNote: 'Match football & bibs provided free; extra ball ₹100/hr',
    defaultRule: 'Turf studs or flat trainers only (no metal studs). Strictly no smoking or glass bottles.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1529900748604-07564a03e7a6?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Badminton',
    label: 'Badminton Court',
    shortLabel: 'Badminton',
    emoji: '🏸',
    subTypes: ['BWF Synthetic Mat', 'Wooden Sprung Floor', 'Hybrid Wooden + Mat', 'Outdoor Recreational Court'],
    defaultSurfaces: ['Vinyl / PVC Mat', 'Wooden Sprung Floor', 'Acrylic Hard'],
    defaultMaxPlayers: 4,
    defaultHourlyRate: 450,
    defaultSlotMinutes: 60,
    defaultAmenities: ['AC Indoor', 'Floodlights', 'Parking', 'Washrooms', 'Changing Room', 'Drinking Water', 'Equipment Rental'],
    defaultEquipmentNote: 'Badminton rackets ₹60/hr, feather shuttle ₹120',
    defaultRule: 'Clean non-marking badminton shoes strictly required on court.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Cricket / Box Cricket',
    label: 'Cricket / Box Cricket Turf',
    shortLabel: 'Cricket',
    emoji: '🏏',
    subTypes: ['Box Cricket Turf', 'Cricket Bowling Net', 'Astro-Turf Pitch', 'Full Cricket Ground', 'Kids Soft-Ball Pitch'],
    defaultSurfaces: ['Synthetic Turf', 'Cement / Concrete', 'Natural Grass'],
    defaultMaxPlayers: 16,
    defaultHourlyRate: 1200,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Drinking Water', 'Seating / Gallery', 'Equipment Rental', 'First Aid Kit'],
    defaultEquipmentNote: 'Stumps, bat & soft tennis balls included',
    defaultRule: 'Soft tennis balls only inside box cricket nets. Respect net boundaries.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Basketball',
    label: 'Basketball Court',
    shortLabel: 'Basketball',
    emoji: '🏀',
    subTypes: ['Full Court (5v5)', 'Half Court (3v3)', 'Indoor Wooden Court', 'Outdoor Acrylic Court'],
    defaultSurfaces: ['Acrylic Hard', 'Wooden Sprung Floor', 'Cement / Concrete'],
    defaultMaxPlayers: 10,
    defaultHourlyRate: 700,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Drinking Water', 'Seating / Gallery'],
    defaultEquipmentNote: 'Standard size 6 & 7 basketballs available at desk ₹80/hr',
    defaultRule: 'Non-marking basketball shoes required for indoor courts. No hanging on rims.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Pickleball',
    label: 'Pickleball Court',
    shortLabel: 'Pickleball',
    emoji: '🏓',
    subTypes: ['Dedicated Outdoor Court', 'Covered All-Weather Court', 'Indoor Acrylic Court'],
    defaultSurfaces: ['Acrylic Hard', 'Vinyl / PVC Mat', 'Cement / Concrete'],
    defaultMaxPlayers: 4,
    defaultHourlyRate: 600,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Drinking Water', 'Equipment Rental', 'Cafe / Refreshments'],
    defaultEquipmentNote: 'Paddles ₹100/pair, outdoor pickleballs included',
    defaultRule: 'Flat court shoes recommended. Maximum 4 players per court slot.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Squash',
    label: 'Squash Court',
    shortLabel: 'Squash',
    emoji: '🎾',
    subTypes: ['Glass-Back Championship Court', 'Indoor Plaster Court', 'Junior Squash Court'],
    defaultSurfaces: ['Wooden Sprung Floor', 'Vinyl / PVC Mat'],
    defaultMaxPlayers: 2,
    defaultHourlyRate: 500,
    defaultSlotMinutes: 60,
    defaultAmenities: ['AC Indoor', 'Changing Room', 'Washrooms', 'Drinking Water', 'Equipment Rental'],
    defaultEquipmentNote: 'Squash rackets ₹100/hr, protective eyewear ₹50',
    defaultRule: 'Non-marking indoor shoes mandatory. Eyewear recommended for juniors.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Table Tennis',
    label: 'Table Tennis Arena',
    shortLabel: 'Table Tennis',
    emoji: '🏓',
    subTypes: ['ITTF Standard Table', 'Coaching / Robot Practice Table', 'Kids Fun Table'],
    defaultSurfaces: ['Wooden Sprung Floor', 'Vinyl / PVC Mat'],
    defaultMaxPlayers: 4,
    defaultHourlyRate: 300,
    defaultSlotMinutes: 60,
    defaultAmenities: ['AC Indoor', 'Parking', 'Washrooms', 'Drinking Water', 'Equipment Rental'],
    defaultEquipmentNote: 'Paddles & 3-star balls included with table booking',
    defaultRule: 'Non-marking shoes preferred. No food or open drinks near tables.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1534158914592-062992fbe900?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Volleyball',
    label: 'Volleyball Court',
    shortLabel: 'Volleyball',
    emoji: '🏐',
    subTypes: ['Outdoor Sand Court', 'Indoor Synthetic Court', 'Throwball / Multi-Net Court'],
    defaultSurfaces: ['Sand', 'Vinyl / PVC Mat', 'Synthetic Turf'],
    defaultMaxPlayers: 12,
    defaultHourlyRate: 700,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Drinking Water', 'First Aid Kit'],
    defaultEquipmentNote: 'Volleyball available at reception ₹50/hr',
    defaultRule: 'Appropriate footwear required on hard/synthetic courts.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Swimming Lane',
    label: 'Swimming Pool / Lane',
    shortLabel: 'Swimming',
    emoji: '🏊',
    subTypes: ['Temperature-Controlled Lane', '25m Semi-Olympic Pool', 'Kids Shallow Learner Pool', 'Private Family Lane'],
    defaultSurfaces: ['Heated Pool', 'Tiled Pool'],
    defaultMaxPlayers: 6,
    defaultHourlyRate: 500,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Changing Room', 'Washrooms', 'Parking', 'Drinking Water', 'First Aid Kit', 'Coach On Request'],
    defaultEquipmentNote: 'Kickboards & pull buoys provided; swim caps mandatory',
    defaultRule: 'Proper nylon/lycra swimwear & swim cap required. Mandatory shower before entry.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1530549387789-4c1017266635?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Skating Rink',
    label: 'Skating Rink',
    shortLabel: 'Skating',
    emoji: '🛼',
    subTypes: ['Indoor Smooth Rink', 'Outdoor Speed Track', 'Kids Beginner Rink'],
    defaultSurfaces: ['Cement / Concrete', 'Acrylic Hard'],
    defaultMaxPlayers: 12,
    defaultHourlyRate: 400,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Drinking Water', 'First Aid Kit', 'Coach On Request'],
    defaultEquipmentNote: 'Helmets & protective pads available on rent ₹100/hr',
    defaultRule: 'Helmet, knee pads, and wrist guards mandatory for children under 14.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1547447134-cd3f5c716030?auto=format&fit=crop&w=800&q=80'
  },
  {
    sportType: 'Multi-Sport Court',
    label: 'Multi-Sport Arena / Ground',
    shortLabel: 'Multi-Sport',
    emoji: '🏟️',
    subTypes: ['Football + Cricket Combo Turf', 'Basketball + Badminton Hall', 'Community Sports Ground', 'Kids Play Turf'],
    defaultSurfaces: ['Synthetic Turf', 'Acrylic Hard', 'Vinyl / PVC Mat'],
    defaultMaxPlayers: 16,
    defaultHourlyRate: 1200,
    defaultSlotMinutes: 60,
    defaultAmenities: ['Floodlights', 'Parking', 'Washrooms', 'Changing Room', 'Drinking Water', 'Seating / Gallery', 'First Aid Kit', 'Cafe / Refreshments'],
    defaultEquipmentNote: 'Multi-sport starter balls/cones available on request',
    defaultRule: 'Follow posted ground rules. Advance slot booking required for floodlights.',
    defaultPhotoUrl: 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=800&q=80'
  }
];

export const COURT_AMENITIES_OPTIONS = [
  'Floodlights',
  'AC Indoor',
  'Parking',
  'Washrooms',
  'Changing Room',
  'Drinking Water',
  'Seating / Gallery',
  'First Aid Kit',
  'Cafe / Refreshments',
  'Equipment Rental',
  'Coach On Request',
  'CCTV & Security'
];

export const COURT_SURFACE_OPTIONS = [
  'Acrylic Hard',
  'Red Clay',
  'FIFA Synthetic Turf',
  'Synthetic Turf',
  'Artificial Grass',
  'Natural Grass',
  'Wooden Sprung Floor',
  'Vinyl / PVC Mat',
  'Cement / Concrete',
  'Sand',
  'Heated Pool',
  'Tiled Pool'
];

export const DEFAULT_COURT_TIME_SLOTS = {
  morning: ['06:00 AM – 07:00 AM', '07:00 AM – 08:00 AM', '08:00 AM – 09:00 AM', '09:00 AM – 10:00 AM'],
  evening: ['04:00 PM – 05:00 PM', '05:00 PM – 06:00 PM', '06:00 PM – 07:00 PM', '07:00 PM – 08:00 PM', '08:00 PM – 09:00 PM', '09:00 PM – 10:00 PM'],
  fullDay: [
    '06:00 AM – 07:00 AM',
    '07:00 AM – 08:00 AM',
    '08:00 AM – 09:00 AM',
    '09:00 AM – 10:00 AM',
    '10:00 AM – 11:00 AM',
    '04:00 PM – 05:00 PM',
    '05:00 PM – 06:00 PM',
    '06:00 PM – 07:00 PM',
    '07:00 PM – 08:00 PM',
    '08:00 PM – 09:00 PM',
    '09:00 PM – 10:00 PM'
  ]
};

export interface ClassCategoryMeta {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  subCategories: string[];
}

export const CLASS_CATEGORIES: ClassCategoryMeta[] = [
  {
    id: 'music-vocals',
    label: 'Music & Vocals',
    shortLabel: 'Music',
    emoji: '🎵',
    subCategories: ['Carnatic Vocal', 'Hindustani Vocal', 'Western Vocal', 'Piano & Keyboard', 'Guitar (Acoustic / Electric)', 'Violin', 'Drums & Percussion', 'Flute', 'Tabla & Mridangam', 'Ukulele']
  },
  {
    id: 'dance-performing',
    label: 'Dance & Performing Arts',
    shortLabel: 'Dance & Drama',
    emoji: '💃',
    subCategories: ['Bharatanatyam', 'Kathak', 'Contemporary Dance', 'Hip-Hop & Freestyle', 'Ballet', 'Bollywood / Zumba Kids', 'Theatre & Acting', 'Public Speaking & Debate', 'Elocution & Storytelling']
  },
  {
    id: 'sports-coaching',
    label: 'Sports & Martial Arts Academies',
    shortLabel: 'Sports Coaching',
    emoji: '🥋',
    subCategories: ['Tennis Coaching Academy', 'Football Coaching Academy', 'Badminton Coaching', 'Cricket Coaching', 'Basketball Coaching', 'Swimming Coaching', 'Roller Skating', 'Karate & Martial Arts', 'Taekwondo', 'Gymnastics & Parkour', 'Kids Yoga & Fitness', 'Archery', 'Table Tennis Coaching']
  },
  {
    id: 'academics-tuition',
    label: 'Academics, Tuition & Mind Games',
    shortLabel: 'Academics',
    emoji: '📚',
    subCategories: ['Math Tuition', 'Science Tuition', 'English & Grammar', 'Hindi / Kannada / Regional', 'School Homework Club', 'Olympiad & Exam Prep', 'Chess Coaching', 'Abacus & Vedic Math', 'Memory & Speed Math']
  },
  {
    id: 'stem-coding',
    label: 'STEM, Coding & Robotics',
    shortLabel: 'STEM & Coding',
    emoji: '🤖',
    subCategories: ['Scratch & Block Coding', 'Python & Web Development', 'Robotics & Arduino', 'LEGO Engineering', 'Space & Astronomy', '3D Printing & CAD', 'AI & App Building for Kids', 'Electronics & Circuits']
  },
  {
    id: 'visual-arts',
    label: 'Visual Arts, Craft & Design',
    shortLabel: 'Arts & Craft',
    emoji: '🎨',
    subCategories: ['Drawing & Sketching', 'Acrylic & Watercolour Painting', 'Pottery & Ceramics', 'Clay Modelling & Sculpture', 'Origami & Paper Craft', 'Calligraphy & Hand Lettering', 'Kids Photography', 'Sewing, Knitting & Design', 'Digital Art & Illustration']
  },
  {
    id: 'early-years',
    label: 'Early Years, Languages & Life Skills',
    shortLabel: 'Life Skills',
    emoji: '🌱',
    subCategories: ['Toddler Playgroup', 'Montessori Enrichment', 'Phonics & Early Reading', 'Kids Baking & Culinary', 'Foreign Languages (French / Spanish / German)', 'Sanskrit & Cultural Heritage', 'Financial Literacy for Kids', 'Mindfulness & SEL', 'Special Needs / Inclusive Therapy']
  }
];

export function isSportsCourtEvent(evt: Partial<CommunityEvent> | null | undefined): boolean {
  if (!evt) return false;
  if (evt.activitySubType === 'sports_court' || Boolean(evt.courtDetails)) return true;
  const combined = `${evt.title || ''} ${evt.category || ''} ${(evt.tags || []).join(' ')}`.toLowerCase();
  return /(tennis court|football court|football turf|badminton court|basketball court|pickleball court|squash court|box cricket|sports court|turf booking|court booking|court rental|lane booking)/i.test(combined);
}

/**
 * Robustly inspects an event to determine its sub-category:
 * - 'event': short-term events (1 to 7 days)
 * - 'activity': swimming, chess, sports, sports court bookings, summer camps
 * - 'classes': permanent classes (music, tuition, etc.)
 */
export function getGatheringSubCategory(evt: Partial<CommunityEvent> | null | undefined): 'event' | 'activity' | 'classes' {
  if (!evt) return 'event';

  // 0. Sports court bookings ALWAYS live under Activities
  if (isSportsCourtEvent(evt)) return 'activity';

  // 1. Explicit itemCategoryType
  if (evt.itemCategoryType === 'event') return 'event';
  if (evt.itemCategoryType === 'activity') return 'activity';
  if (evt.itemCategoryType === 'classes') return 'classes';

  // 2. Explicit eventType matching
  if (evt.eventType === 'class') return 'classes';
  if (evt.eventType === 'activity') return 'activity';
  if (evt.eventType === 'event') return 'event';

  // 3. Category matching
  const cat = (evt.category || '').toLowerCase();
  if (cat.includes('class') || cat.includes('tuition') || cat.includes('academic') || cat.includes('music')) {
    return 'classes';
  }
  if (cat.includes('activity') || cat.includes('sport') || cat.includes('court') || cat.includes('turf') || cat.includes('swim') || cat.includes('chess') || cat.includes('camp') || cat.includes('competition')) {
    return 'activity';
  }

  // 4. Text semantic heuristic from title, tags, description
  const combined = `${evt.title || ''} ${(evt.tags || []).join(' ')} ${evt.description || ''}`.toLowerCase();

  // Check permanent classes first (music, tuition, robotics, pottery studio, coaching)
  if (/(tuition|music class|vocal|flute|carnatic|classical music|math tuition|science tuition|academic coach|curriculum|coding class|robotics academy|pottery studio|dance academy|karate class|guitar|piano|violin)/i.test(combined)) {
    return 'classes';
  }

  // Check activities (swimming, chess, sports, courts, turfs, summer camps, drills, tournaments)
  if (/(swim|chess|football|soccer|cricket|sports|agility|relay|summer camp|winter camp|day camp|athletics|skating|badminton|tennis|pickleball|squash|court|turf|adventure camp|trek|obstacle course)/i.test(combined)) {
    return 'activity';
  }

  // Default to short-term event (1-7 days)
  return 'event';
}

/**
 * Returns user-friendly duration / schedule pill text
 */
export function getEventDurationLabel(evt: Partial<CommunityEvent>): string {
  if (isSportsCourtEvent(evt)) {
    const mins = evt.courtDetails?.slotDurationMinutes || 60;
    return `${mins} Min Court Slot`;
  }
  const subCategory = getGatheringSubCategory(evt);
  if (subCategory === 'event') {
    if (evt.startDate && evt.endDate && evt.startDate !== evt.endDate) {
      return '1–7 Days Event';
    }
    return 'Short-Term (1–7 Days)';
  }
  if (subCategory === 'activity') {
    return 'Activity & Sports Camp';
  }
  return 'Permanent Weekly Class';
}
