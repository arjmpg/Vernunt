import React, { useState } from 'react';
import { CommunityEvent, TicketTier, EventScheduleItem, SportsCourtDetails } from '../../types.ts';
import { 
  X, Plus, Trash2, Calendar, Clock, MapPin, Ticket, 
  Sparkles, Image, Tag, ShieldCheck, DollarSign, Check, Users,
  Video, Link2, ExternalLink, BookOpen, Palette, Trophy, AlertCircle, Laptop, CalendarRange
} from 'lucide-react';
import AestheticImageUploader from '../AestheticImageUploader.tsx';
import { sendEventPublishedNotification } from '../../utils/notifications.ts';
import { calculateEventCommissionPolicy } from '../../utils/ticketingCommission.ts';
import { db } from '../../utils/firebase.ts';
import { doc, setDoc } from 'firebase/firestore';
import EventHostQrShareModal from './EventHostQrShareModal.tsx';
import { fetchAiCatalogAssist } from '../../utils/marketplaceAiEngine.ts';
import { triggerAutoIndex } from '../../services/seoAutoIndexer.ts';
import {
  SPORTS_COURT_CATEGORIES,
  CLASS_CATEGORIES,
  COURT_AMENITIES_OPTIONS,
  COURT_SURFACE_OPTIONS,
  DEFAULT_COURT_TIME_SLOTS
} from '../../utils/gatheringCategories.ts';

interface CreateEventWizardModalProps {
  userProfile: any;
  onClose: () => void;
  onAddEvent: (newEvent: CommunityEvent) => void;
  onDirectBook?: (newEvent: CommunityEvent) => void;
  customCategories?: any[];
  initialSubCategory?: 'event' | 'classes' | 'activity';
  initialActivitySubType?: 'sports_court' | 'general';
}

export default function CreateEventWizardModal({
  userProfile,
  onClose,
  onAddEvent,
  onDirectBook,
  customCategories = [],
  initialSubCategory,
  initialActivitySubType
}: CreateEventWizardModalProps) {
  // Published Event QR Stage
  const [publishedEvent, setPublishedEvent] = useState<CommunityEvent | null>(null);

  // Top-Level Classification: Event vs Classes vs Activity
  const [itemCategoryType, setItemCategoryType] = useState<'event' | 'classes' | 'activity'>(
    initialActivitySubType === 'sports_court' ? 'activity' : (initialSubCategory || 'event')
  );
  const [activitySubType, setActivitySubType] = useState<'sports_court' | 'general'>(
    initialActivitySubType || 'general'
  );

  // Delivery Mode: Physical In-Person vs Virtual Online
  const [deliveryMode, setDeliveryMode] = useState<'physical' | 'virtual'>('physical');

  // Basic Information
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(
    initialActivitySubType === 'sports_court' ? 'Sports Court' : initialSubCategory === 'classes' ? 'Class' : initialSubCategory === 'activity' ? 'Activity' : 'Event'
  );
  
  // Date and Time: Start Date and End Date
  const todayStr = new Date().toISOString().split('T')[0];
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [time, setTime] = useState(initialActivitySubType === 'sports_court' ? '06:00 AM – 10:00 PM' : '');

  // Physical Location Fields
  const [location, setLocation] = useState(userProfile?.location?.address || '');
  const [venueDetails, setVenueDetails] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');

  // Virtual Online Fields (Google Chat / Meet)
  const [googleChatLink, setGoogleChatLink] = useState('');
  const [virtualPlatform, setVirtualPlatform] = useState('Google Meet');
  const [virtualMeetingDetails, setVirtualMeetingDetails] = useState('');

  // Classes Specific Dynamic Fields + Structured Categories
  const [classCategory, setClassCategory] = useState<string>(CLASS_CATEGORIES[0].label);
  const [classSubCategory, setClassSubCategory] = useState<string>(CLASS_CATEGORIES[0].subCategories[0]);
  const [subjectSkill, setSubjectSkill] = useState('');
  const [batchSchedule, setBatchSchedule] = useState('');
  const [batchSize, setBatchSize] = useState<number>(15);
  const [prerequisites, setPrerequisites] = useState('');

  // Activity Specific Dynamic Fields
  const [activityTheme, setActivityTheme] = useState('');
  const [suppliesProvided, setSuppliesProvided] = useState('');
  const [thingsToBring, setThingsToBring] = useState('');

  // Sports Court Specific Details (placed under Activities)
  const defaultTennisMeta = SPORTS_COURT_CATEGORIES[0];
  const [courtSportType, setCourtSportType] = useState<SportsCourtDetails['sportType']>(defaultTennisMeta.sportType);
  const [courtSubType, setCourtSubType] = useState<string>(defaultTennisMeta.subTypes[0]);
  const [courtSurfaceType, setCourtSurfaceType] = useState<string>(defaultTennisMeta.defaultSurfaces[0]);
  const [courtEnvironment, setCourtEnvironment] = useState<'Indoor' | 'Outdoor' | 'Covered Outdoor'>('Outdoor');
  const [courtLighting, setCourtLighting] = useState<boolean>(true);
  const [courtsCount, setCourtsCount] = useState<number>(2);
  const [maxPlayersPerCourt, setMaxPlayersPerCourt] = useState<number>(defaultTennisMeta.defaultMaxPlayers);
  const [slotDurationMinutes, setSlotDurationMinutes] = useState<30 | 60 | 90 | 120>(defaultTennisMeta.defaultSlotMinutes);
  const [courtHourlyRate, setCourtHourlyRate] = useState<number>(defaultTennisMeta.defaultHourlyRate);
  const [courtPeakRate, setCourtPeakRate] = useState<string>('800');
  const [courtPeakHoursLabel, setCourtPeakHoursLabel] = useState<string>('6:00 PM – 10:00 PM & Weekends');
  const [courtEquipRental, setCourtEquipRental] = useState<boolean>(true);
  const [courtEquipNote, setCourtEquipNote] = useState<string>(defaultTennisMeta.defaultEquipmentNote);
  const [courtAmenities, setCourtAmenities] = useState<string[]>(defaultTennisMeta.defaultAmenities);
  const [courtRulesPolicy, setCourtRulesPolicy] = useState<string>(defaultTennisMeta.defaultRule);
  const [courtOpenDays, setCourtOpenDays] = useState<string>('Mon – Sun');
  const [courtOperatingHours, setCourtOperatingHours] = useState<string>('06:00 AM – 10:00 PM');
  const [courtCoachingAddon, setCourtCoachingAddon] = useState<boolean>(false);
  const [courtCoachingPrice, setCourtCoachingPrice] = useState<string>('500');
  const [courtInstantConfirm, setCourtInstantConfirm] = useState<boolean>(true);
  const [courtCancellationPolicy, setCourtCancellationPolicy] = useState<string>('Free reschedule up to 6 hours before slot time.');

  // Event Specific Dynamic Fields
  const [eventGenre, setEventGenre] = useState('');
  const [chiefGuest, setChiefGuest] = useState('');
  const [dressCode, setDressCode] = useState('');
  const [refreshmentsIncluded, setRefreshmentsIncluded] = useState('');

  // Common Visuals & Demographic
  const [photoUrl, setPhotoUrl] = useState('');
  const [targetAgeRange, setTargetAgeRange] = useState('');
  const [tagsStr, setTagsStr] = useState('');
  
  // Recurring slots
  const [isRecurring, setIsRecurring] = useState(initialActivitySubType === 'sports_court');
  const [recurringSlots, setRecurringSlots] = useState<string[]>(
    initialActivitySubType === 'sports_court' ? DEFAULT_COURT_TIME_SLOTS.fullDay : []
  );
  const [newSlotInput, setNewSlotInput] = useState('');

  // Ticket Tiers Builder (WooEvents)
  const [ticketTiers, setTicketTiers] = useState<TicketTier[]>([
    {
      id: 'tier-1',
      name: 'Standard Admission (1 Child + 1 Parent)',
      price: 199,
      capacity: 35,
      remainingStock: 35,
      description: 'Complete access to activities and participation certificate.',
      maxPerOrder: 4,
      includesKit: false
    },
    {
      id: 'tier-2',
      name: 'VIP Explorer Pass + Activity Kit',
      price: 399,
      capacity: 15,
      remainingStock: 15,
      description: 'Priority seating, personal guidance coach, and take-home craft kit.',
      maxPerOrder: 2,
      includesKit: true
    }
  ]);

  // Schedule Timeline Builder
  const [scheduleAgenda, setScheduleAgenda] = useState<EventScheduleItem[]>([
    { id: 'sch-1', time: '10:00 AM', title: 'Welcome & Icebreaker Games', speaker: 'Host', description: 'Fun interactive games for kids' },
    { id: 'sch-2', time: '10:30 AM', title: 'Hands-on Session & Creative Workshop', speaker: 'Lead Instructor', description: 'Guided hands-on activity' },
    { id: 'sch-3', time: '11:45 AM', title: 'Snacks & Certificates Distribution', description: 'Healthy refreshments & photo session' }
  ]);

  const [newAgendaTime, setNewAgendaTime] = useState('');
  const [newAgendaTitle, setNewAgendaTitle] = useState('');

  const [wizardStep, setWizardStep] = useState<'basics' | 'tickets' | 'agenda'>('basics');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAiAssisting, setIsAiAssisting] = useState(false);
  const [aiAssistMessage, setAiAssistMessage] = useState<string | null>(null);

  const handleAiAutoWriteEvent = async () => {
    if (!title.trim()) {
      setValidationError('Enter a title first so AI can generate descriptions, classification, and tags.');
      return;
    }
    setValidationError(null);
    setAiAssistMessage(null);
    setIsAiAssisting(true);
    try {
      const { mode, data } = await fetchAiCatalogAssist({
        targetType: 'event',
        title: title.trim(),
        category,
        notes: description.trim() || `${itemCategoryType} (${deliveryMode})`,
        price: ticketTiers[0]?.price
      });
      if (data.description) setDescription(data.description);
      if (data.category) setCategory(data.category);
      if (data.targetAgeRange) setTargetAgeRange(data.targetAgeRange);
      if (Array.isArray(data.tags) && data.tags.length > 0) {
        setTagsStr(data.tags.join(', '));
      }
      if (Array.isArray(data.recommendedAgenda) && data.recommendedAgenda.length > 0) {
        setScheduleAgenda(
          data.recommendedAgenda.map((item, idx) => ({
            id: `ai-sch-${Date.now()}-${idx}`,
            time: item.time,
            title: item.title,
            description: data.highlightsPitch || ''
          }))
        );
      }
      setAiAssistMessage(
        mode
          ? 'Auto-generated promotional description, age bracket, discovery tags & agenda.'
          : 'Auto-generated event description and tags.'
      );
    } catch (err: any) {
      setValidationError(err?.message || 'AI Assistant could not generate copy right now.');
    } finally {
      setIsAiAssisting(false);
    }
  };

  const applyCourtSportDefaults = (sportType: SportsCourtDetails['sportType']) => {
    const meta = SPORTS_COURT_CATEGORIES.find((c) => c.sportType === sportType) || SPORTS_COURT_CATEGORIES[0];
    setCourtSportType(meta.sportType);
    setCourtSubType(meta.subTypes[0]);
    setCourtSurfaceType(meta.defaultSurfaces[0]);
    setMaxPlayersPerCourt(meta.defaultMaxPlayers);
    setSlotDurationMinutes(meta.defaultSlotMinutes);
    setCourtHourlyRate(meta.defaultHourlyRate);
    setCourtAmenities(meta.defaultAmenities);
    setCourtEquipNote(meta.defaultEquipmentNote);
    setCourtRulesPolicy(meta.defaultRule);
    setCategory(`${meta.shortLabel} Court`);
    setTagsStr(`${meta.shortLabel}, Sports Court, Court Booking, ${meta.subTypes[0]}, Activity`);
    setIsRecurring(true);
    if (recurringSlots.length === 0) setRecurringSlots(DEFAULT_COURT_TIME_SLOTS.fullDay);
    if (!time.trim()) setTime('06:00 AM – 10:00 PM');
  };

  // Sync category display name when itemCategoryType switches
  const handleItemTypeChange = (type: 'event' | 'classes' | 'activity') => {
    setItemCategoryType(type);
    if (type === 'classes') {
      setActivitySubType('general');
      setCategory(classCategory || 'Class');
      if (!title || title.includes('Workshop') || title.includes('Event') || title.includes('Activity') || title.includes('Carnival')) {
        setTitle('Permanent Music / Tuition Class');
      }
      setTagsStr(`${classCategory}, ${classSubCategory}, Permanent Class, Kids, Learning`);
    } else if (type === 'activity') {
      if (activitySubType === 'sports_court') {
        applyCourtSportDefaults(courtSportType);
      } else {
        setCategory('Activity');
        if (!title || title.includes('Class') || title.includes('Event') || title.includes('Activity') || title.includes('Carnival')) {
          setTitle('Junior Swimming / Chess / Sports Summer Camp');
        }
        setTagsStr('Swimming, Chess, Sports, Summer Camp, Activity');
      }
    } else {
      setActivitySubType('general');
      setCategory('Event');
      if (!title || title.includes('Class') || title.includes('Activity') || title.includes('Camp')) {
        setTitle('Weekend Family Carnival (1–7 Days)');
      }
      setTagsStr('Carnival, Festival, 1-7 Days, Weekend Event, Kids');
    }
  };

  const handleAddTier = () => {
    const newTier: TicketTier = {
      id: `tier-${Date.now()}`,
      name: 'General Pass',
      price: 249,
      capacity: 25,
      remainingStock: 25,
      description: 'Admission tier details and inclusions',
      maxPerOrder: 4,
      includesKit: false
    };
    setTicketTiers([...ticketTiers, newTier]);
  };

  const handleRemoveTier = (tierId: string) => {
    if (ticketTiers.length <= 1) return;
    setTicketTiers(ticketTiers.filter(t => t.id !== tierId));
  };

  const handleUpdateTier = (tierId: string, field: keyof TicketTier, value: any) => {
    setTicketTiers(ticketTiers.map(t => t.id === tierId ? { ...t, [field]: value } : t));
  };

  const handleAddRecurringSlot = () => {
    if (!newSlotInput.trim()) return;
    setRecurringSlots([...recurringSlots, newSlotInput.trim()]);
    setNewSlotInput('');
  };

  const handleAddAgendaItem = () => {
    if (!newAgendaTime || !newAgendaTitle) return;
    setScheduleAgenda([
      ...scheduleAgenda,
      {
        id: `sch-${Date.now()}`,
        time: newAgendaTime,
        title: newAgendaTitle
      }
    ]);
    setNewAgendaTime('');
    setNewAgendaTitle('');
  };

  const validateAllFields = (): boolean => {
    setValidationError(null);

    if (!title.trim()) {
      setValidationError('Please enter a Title for your ' + (itemCategoryType === 'classes' ? 'Class' : itemCategoryType === 'activity' ? 'Activity' : 'Event') + '.');
      setWizardStep('basics');
      return false;
    }

    if (!startDate) {
      setValidationError('Please select an Event Start Date.');
      setWizardStep('basics');
      return false;
    }

    if (!endDate) {
      setValidationError('Please select an Event End Date.');
      setWizardStep('basics');
      return false;
    }

    if (new Date(endDate) < new Date(startDate)) {
      setValidationError('Event End Date cannot be earlier than Event Start Date.');
      setWizardStep('basics');
      return false;
    }

    if (!time.trim()) {
      setValidationError('Please enter the timing (e.g. 10:00 AM - 12:30 PM).');
      setWizardStep('basics');
      return false;
    }

    if (deliveryMode === 'physical') {
      if (!location.trim()) {
        setValidationError('Please specify the physical venue address or studio location.');
        setWizardStep('basics');
        return false;
      }
    } else {
      if (!googleChatLink.trim()) {
        setValidationError('Please provide the Google Chat or Google Meet link for virtual access.');
        setWizardStep('basics');
        return false;
      }
    }

    return true;
  };

  const handleCompleteAndPublish = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!validateAllFields()) return;

    setIsSubmitting(true);
    setValidationError(null);

    try {
      const basePrice = ticketTiers[0]?.price || 0;
      const totalCapacity = ticketTiers.reduce((acc, t) => acc + (t.capacity || 0), 0);
      const hostRole = (userProfile?.role === 'influencer' || userProfile?.isInfluencer) ? 'influencer' : 'standard';
      const isInfluencer = hostRole === 'influencer';
      const policy = calculateEventCommissionPolicy({
        id: `evt-${Date.now()}`,
        hostName: userProfile?.parentName || 'Community Organizer',
        hostRole: hostRole,
        isInfluencerHost: isInfluencer
      } as any, userProfile);

      const isCourt = itemCategoryType === 'activity' && activitySubType === 'sports_court';
      const selectedCourtMeta = SPORTS_COURT_CATEGORIES.find((c) => c.sportType === courtSportType) || SPORTS_COURT_CATEGORIES[0];
      const computedCourtTiers: TicketTier[] = isCourt
        ? [
            {
              id: 'court-tier-standard',
              name: `${selectedCourtMeta.shortLabel} Court – Standard ${slotDurationMinutes} Min Slot`,
              price: Math.max(0, Number(courtHourlyRate) || 0),
              capacity: Math.max(1, Number(courtsCount) || 1),
              remainingStock: Math.max(1, Number(courtsCount) || 1),
              description: `${courtSubType} • ${courtSurfaceType} • Up to ${maxPlayersPerCourt} players`,
              maxPerOrder: Math.max(1, Number(courtsCount) || 1),
              includesKit: false
            },
            ...(Number(courtPeakRate) > 0
              ? [
                  {
                    id: 'court-tier-peak',
                    name: `Peak / Floodlight Slot (${courtPeakHoursLabel || 'Evening & Weekends'})`,
                    price: Math.max(0, Number(courtPeakRate) || 0),
                    capacity: Math.max(1, Number(courtsCount) || 1),
                    remainingStock: Math.max(1, Number(courtsCount) || 1),
                    description: `Floodlit ${courtSubType} slot • Up to ${maxPlayersPerCourt} players`,
                    maxPerOrder: Math.max(1, Number(courtsCount) || 1),
                    includesKit: false
                  }
                ]
              : []),
            ...(courtCoachingAddon && Number(courtCoachingPrice) > 0
              ? [
                  {
                    id: 'court-tier-coaching',
                    name: `Court Slot + Certified Coach Session`,
                    price: Math.max(0, (Number(courtHourlyRate) || 0) + (Number(courtCoachingPrice) || 0)),
                    capacity: Math.max(1, Number(courtsCount) || 1),
                    remainingStock: Math.max(1, Number(courtsCount) || 1),
                    description: `${slotDurationMinutes} min court booking plus 1-on-1 / small group coach`,
                    maxPerOrder: 2,
                    includesKit: true
                  }
                ]
              : [])
          ]
        : ticketTiers;

      const resolvedBasePrice = isCourt ? Math.max(0, Number(courtHourlyRate) || 0) : basePrice;
      const resolvedTotalCapacity = isCourt ? Math.max(1, Number(courtsCount) || 1) : totalCapacity;
      const resolvedCourtDetails: SportsCourtDetails | undefined = isCourt
        ? {
            sportType: courtSportType,
            courtSubType,
            surfaceType: courtSurfaceType,
            environment: courtEnvironment,
            lightingAvailable: courtLighting,
            courtsCount: Math.max(1, Number(courtsCount) || 1),
            maxPlayersPerCourt: Math.max(1, Number(maxPlayersPerCourt) || 4),
            slotDurationMinutes,
            hourlyRate: Math.max(0, Number(courtHourlyRate) || 0),
            peakHourlyRate: Number(courtPeakRate) > 0 ? Number(courtPeakRate) : undefined,
            peakHoursLabel: courtPeakHoursLabel.trim() || undefined,
            equipmentRentalAvailable: courtEquipRental,
            equipmentRentalNote: courtEquipNote.trim() || undefined,
            amenities: courtAmenities,
            rulesAndShoePolicy: courtRulesPolicy.trim() || undefined,
            openDays: courtOpenDays.trim() || 'Mon – Sun',
            operatingHours: courtOperatingHours.trim() || time.trim(),
            bookingTimeSlots: recurringSlots.length > 0 ? recurringSlots : DEFAULT_COURT_TIME_SLOTS.fullDay,
            allowCoachingAddon: courtCoachingAddon,
            coachingAddonPrice: courtCoachingAddon && Number(courtCoachingPrice) > 0 ? Number(courtCoachingPrice) : undefined,
            instantConfirmation: courtInstantConfirm,
            cancellationPolicy: courtCancellationPolicy.trim() || undefined
          }
        : undefined;

      // Default high quality image based on category
      const fallbackImage = isCourt
        ? selectedCourtMeta.defaultPhotoUrl
        : itemCategoryType === 'classes' 
        ? 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=600&q=80'
        : itemCategoryType === 'activity'
        ? 'https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=600&q=80'
        : 'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&q=80';

      const resolvedDateString = startDate === endDate ? startDate : `${startDate} to ${endDate}`;
      const resolvedTags = Array.from(
        new Set([
          ...tagsStr.split(',').map((t) => t.trim()).filter(Boolean),
          ...(isCourt ? [selectedCourtMeta.shortLabel, 'Sports Court', 'Court Booking', courtSubType] : []),
          ...(itemCategoryType === 'classes' ? [classCategory, classSubCategory].filter(Boolean) : [])
        ])
      );

      const isDirectAdminCreator = userProfile?.userRole === 'Admin';
      const resolvedApprovalStatus: 'pending' | 'approved' = isDirectAdminCreator ? 'approved' : 'pending';
      const resolvedHostTitle =
        userProfile?.companyName ||
        (userProfile as any)?.organizationName ||
        (userProfile as any)?.hostOrganizationName ||
        userProfile?.parentName ||
        'Community Organizer';
      const resolvedHostPhone = userProfile?.phoneNumber || userProfile?.phone || '';

      const newEvent: CommunityEvent = {
        id: isCourt ? `court-${Date.now()}` : `evt-${Date.now()}`,
        title: title.trim(),
        description:
          description.trim() ||
          (isCourt
            ? `Bookable ${courtEnvironment.toLowerCase()} ${selectedCourtMeta.label} (${courtSubType}, ${courtSurfaceType}) for up to ${maxPlayersPerCourt} players.`
            : `Exciting ${itemCategoryType} designed for kids and families with hands-on engagement.`),
        category: isCourt ? `${selectedCourtMeta.shortLabel} Court` : itemCategoryType === 'classes' ? classCategory : category,
        date: resolvedDateString,
        startDate: startDate,
        endDate: endDate,
        time: time.trim() || courtOperatingHours.trim() || '06:00 AM – 10:00 PM',
        location: deliveryMode === 'virtual' ? 'Virtual (Online via Google Meet & Chat)' : location.trim(),
        hostName: resolvedHostTitle,
        ...(userProfile?.id ? { hostId: userProfile.id } : {}),
        ...(userProfile?.email ? { organizerEmail: userProfile.email } : {}),
        ...(resolvedHostPhone ? { organizerPhone: resolvedHostPhone } : {}),
        approvalStatus: resolvedApprovalStatus,
        ...(isDirectAdminCreator
          ? {
              approvedAt: new Date().toISOString(),
              approvedBy: userProfile?.email || 'Admin',
            }
          : {}),
        attendeesCount: 0,
        attendeesUnitLabel: isCourt ? 'Slots Booked' : undefined,
        joined: false,
        photoUrl: photoUrl.trim() || fallbackImage,
        tags: resolvedTags,
        ticketPrice: resolvedBasePrice,
        maxCapacity: resolvedTotalCapacity,
        targetAgeRange: targetAgeRange.trim() || (isCourt ? 'All Ages & Families' : ''),
        venueAddressDetails: deliveryMode === 'virtual' ? `Online Platform: ${virtualPlatform}` : venueDetails.trim(),
        googleMapsUrl: deliveryMode === 'virtual' ? '' : (googleMapsUrl.trim() || `https://maps.google.com/?q=${encodeURIComponent(location.trim())}`),
        lat: (typeof userProfile?.location?.lat === 'number' ? userProfile.location.lat : 12.9716) + (Math.random() - 0.5) * 0.005,
        lng: (typeof userProfile?.location?.lng === 'number' ? userProfile.location.lng : 77.5946) + (Math.random() - 0.5) * 0.005,
        iconEmoji: isCourt ? selectedCourtMeta.emoji : undefined,
        
        // Multi-day, Classification & Virtual Links
        itemCategoryType: isCourt ? 'activity' : itemCategoryType,
        activitySubType: isCourt ? 'sports_court' : itemCategoryType === 'activity' ? 'general' : undefined,
        classCategory: itemCategoryType === 'classes' ? classCategory : undefined,
        classSubCategory: itemCategoryType === 'classes' ? classSubCategory : undefined,
        courtDetails: resolvedCourtDetails,
        eventType: isCourt ? 'activity' : itemCategoryType === 'classes' ? 'class' : itemCategoryType,
        deliveryMode: isCourt ? 'physical' : deliveryMode,
        googleChatLink: !isCourt && deliveryMode === 'virtual' ? googleChatLink.trim() : undefined,
        virtualPlatform: !isCourt && deliveryMode === 'virtual' ? virtualPlatform : undefined,
        virtualMeetingDetails: !isCourt && deliveryMode === 'virtual' ? virtualMeetingDetails.trim() : undefined,
        
        // Dynamic category attributes
        subjectSkill: itemCategoryType === 'classes' ? (subjectSkill.trim() || classSubCategory) : undefined,
        batchSchedule: itemCategoryType === 'classes' ? batchSchedule.trim() : undefined,
        batchSize: itemCategoryType === 'classes' ? batchSize : undefined,
        prerequisites: itemCategoryType === 'classes' ? prerequisites.trim() : undefined,
        activityTheme: itemCategoryType === 'activity' ? (isCourt ? `${selectedCourtMeta.label} • ${courtSubType}` : activityTheme.trim()) : undefined,
        suppliesProvided: itemCategoryType === 'activity' ? (isCourt ? courtEquipNote.trim() : suppliesProvided.trim()) : undefined,
        thingsToBring: itemCategoryType === 'activity' ? (isCourt ? courtRulesPolicy.trim() : thingsToBring.trim()) : undefined,
        eventGenre: itemCategoryType === 'event' ? eventGenre.trim() : undefined,
        chiefGuest: itemCategoryType === 'event' ? chiefGuest.trim() : undefined,
        dressCode: itemCategoryType === 'event' ? dressCode.trim() : undefined,
        refreshmentsIncluded: itemCategoryType === 'event' ? refreshmentsIncluded.trim() : undefined,

        // WooEvents parameters
        ticketTiers: computedCourtTiers,
        scheduleAgenda: scheduleAgenda,
        isRecurring: isCourt ? true : isRecurring,
        recurringSlots: isCourt
          ? (recurringSlots.length > 0 ? recurringSlots : DEFAULT_COURT_TIME_SLOTS.fullDay)
          : isRecurring
          ? recurringSlots
          : undefined,
        freeTicketsQuota: policy.freeTicketsQuota,
        freeTicketsIssued: 0,
        isInfluencerHost: isInfluencer,
        hostRole: hostRole,
        isMock: false, // Genuine user-created listing!
        organizerContact: {
          name: resolvedHostTitle,
          phone: resolvedHostPhone,
          email: userProfile?.email
        }
      };

      // 1. Dispatch in parent state
      onAddEvent(newEvent);

      // 2. Persist in LocalStorage
      try {
        const stored = localStorage.getItem('vernunt_user_created_events');
        const existingList = stored ? JSON.parse(stored) : [];
        localStorage.setItem('vernunt_user_created_events', JSON.stringify([newEvent, ...existingList]));
      } catch (lsErr) {
        console.warn('LocalStorage save note:', lsErr);
      }

      // 3. Persist in Firestore
      try {
        if (db) {
          await setDoc(doc(db, 'events', newEvent.id), newEvent);
        }
      } catch (fsErr) {
        console.warn('Firestore event persist note:', fsErr);
      }

      // 4. Send Organizer Notification (Approved immediately if Admin, else Admin Approval Pending acknowledgement)
      if (isDirectAdminCreator && userProfile?.email) {
        sendEventPublishedNotification(newEvent, userProfile.email).catch((err) => {
          console.warn('Organizer publishing alert note:', err);
        });
      }

      // 5. Automatic Real-Time Google Search Console & IndexNow Indexing (only once approved)
      if (isDirectAdminCreator) {
        try {
          triggerAutoIndex({
            type: 'event',
            item: {
              id: newEvent.id,
              title: newEvent.title,
              name: newEvent.title,
              slug: (newEvent as any).slug || newEvent.id,
              subcat: (newEvent as any).subCategory || 'event',
              description: newEvent.description,
              imageUrl: (newEvent as any).imageUrl || newEvent.photoUrl,
              price: (newEvent as any).price ?? newEvent.ticketPrice,
              url: `https://app.vernunt.com/events/${(newEvent as any).subCategory || 'event'}/${(newEvent as any).slug || newEvent.id}`
            }
          }).catch(() => {});
        } catch {
          // Safe fallback
        }
      }

      setIsSubmitting(false);
      // Present Host QR Pass Station (or Pending Approval confirmation for host submissions)
      setPublishedEvent(newEvent);
    } catch (err: any) {
      console.error('Failed to complete event creation:', err);
      setValidationError('Failed to complete registration: ' + (err.message || 'Please check inputs and retry.'));
      setIsSubmitting(false);
    }
  };

  // If newly submitted by a non-admin host, show clear Admin Approval Pending confirmation
  if (publishedEvent && publishedEvent.approvalStatus === 'pending') {
    return (
      <div className="fixed inset-0 z-[130] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-slate-900">Submitted for Admin Approval</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong className="text-slate-900">{publishedEvent.title}</strong> has been saved and queued for Vernunt Admin review. Once approved, it will go live for bookings and you will receive an instant notification via <strong>Email and SMS</strong>.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left text-xs text-slate-600 space-y-1">
            <div><strong className="text-slate-800">Host / Academy:</strong> {publishedEvent.hostName}</div>
            <div><strong className="text-slate-800">Category:</strong> {publishedEvent.category}</div>
            <div><strong className="text-slate-800">Status:</strong> <span className="font-semibold text-amber-700">Pending Admin Review</span></div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // If newly published directly by Admin, render dedicated Host Event QR Code Station
  if (publishedEvent) {
    return (
      <EventHostQrShareModal
        event={publishedEvent}
        isNewCreated={true}
        onClose={onClose}
        onDirectBook={(evt) => {
          onClose();
          if (onDirectBook) {
            onDirectBook(evt);
          }
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-orange-600 via-amber-600 to-amber-700 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-white border border-white/30 shadow-inner">
              {itemCategoryType === 'classes' ? <BookOpen className="w-5 h-5" /> : itemCategoryType === 'activity' ? <Palette className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-orange-200 block">
                Vernunt Host Creator Studio
              </span>
              <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                <span>Create {itemCategoryType === 'classes' ? 'Classes' : itemCategoryType === 'activity' ? 'Activities' : 'Event'}</span>
                {deliveryMode === 'virtual' && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/80 text-white border border-blue-300/40">
                    Virtual (Online)
                  </span>
                )}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Validation Error Banner */}
        {validationError && (
          <div className="bg-rose-50 border-b border-rose-200 px-5 py-3 flex items-start gap-2.5 text-xs text-rose-700 font-semibold animate-shake">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">{validationError}</div>
            <button 
              type="button" 
              onClick={() => setValidationError(null)} 
              className="text-rose-500 hover:text-rose-700 text-xs font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Primary Classification Selector: Event (1-7 Days) vs Activity (Swimming, Chess, Sports) vs Classes (Permanent Music, Tuition) */}
        <div className="bg-slate-50 border-b border-slate-200 p-4 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 block">
                1. Select Gathering Sub-Category *
              </span>
              <p className="text-[11px] text-slate-500">
                Choose format to configure schedule, duration and pass tiers
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/80 rounded-2xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleItemTypeChange('event')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  itemCategoryType === 'event'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Short term events like 1 to 7 days (festivals, popups, carnivals)"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>🎪 Event (1–7d)</span>
              </button>
              <button
                type="button"
                onClick={() => handleItemTypeChange('activity')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  itemCategoryType === 'activity'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Activities as swimming, chess, sports, summer camps etc."
              >
                <Palette className="w-3.5 h-3.5" />
                <span>🏊 Activity</span>
              </button>
              <button
                type="button"
                onClick={() => handleItemTypeChange('classes')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  itemCategoryType === 'classes'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Classes as permanent classes like music, tuition etc."
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>🎓 Class (Perm.)</span>
              </button>
            </div>
          </div>

          {/* Sub-Category Explanation Note */}
          <div className={`p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
            itemCategoryType === 'classes'
              ? 'bg-purple-50 border-purple-200 text-purple-900'
              : itemCategoryType === 'activity'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}>
            <div className="flex items-center gap-2">
              <span className="text-base shrink-0">
                {itemCategoryType === 'classes' ? '🎓' : itemCategoryType === 'activity' ? '🏊' : '🎪'}
              </span>
              <div>
                <strong className="block font-black">
                  {itemCategoryType === 'classes' 
                    ? 'Permanent Classes (Music, Tuition, Academies, etc.)' 
                    : itemCategoryType === 'activity'
                    ? 'Recreational Activities & Camps (Swimming, Chess, Sports, Summer Camps)'
                    : 'Short-Term Events (1 to 7 Days Duration)'}
                </strong>
                <span className="text-[10px] opacity-85">
                  {itemCategoryType === 'classes'
                    ? 'Ongoing regular weekly sessions: music lessons, school tuition batches, robotics academy, pottery studio & dance.'
                    : itemCategoryType === 'activity'
                    ? 'Active physical & mental sports: swimming coaching, chess tournaments, football drills, summer camps & outdoor adventure.'
                    : 'Short-term experiences lasting 1 to 7 days: weekend family popups, carnivals, puppet shows, festivals & exhibitions.'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Step Progress Navigation */}
        <div className="flex border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setWizardStep('basics')}
            className={`flex-1 py-3 text-xs font-bold border-b-2 flex items-center justify-center gap-1.5 transition ${
              wizardStep === 'basics'
                ? 'border-orange-600 text-orange-600 bg-orange-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>1. Core Details & Format</span>
          </button>
          <button
            type="button"
            onClick={() => setWizardStep('tickets')}
            className={`flex-1 py-3 text-xs font-bold border-b-2 flex items-center justify-center gap-1.5 transition ${
              wizardStep === 'tickets'
                ? 'border-orange-600 text-orange-600 bg-orange-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>2. Passes & Pricing</span>
          </button>
          <button
            type="button"
            onClick={() => setWizardStep('agenda')}
            className={`flex-1 py-3 text-xs font-bold border-b-2 flex items-center justify-center gap-1.5 transition ${
              wizardStep === 'agenda'
                ? 'border-orange-600 text-orange-600 bg-orange-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>3. Timeline & Photos</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleCompleteAndPublish} className="p-5 overflow-y-auto flex-1 space-y-4">

          {/* STEP 1: BASICS, DATES, DELIVERY FORMAT & DYNAMIC FIELDS */}
          {wizardStep === 'basics' && (
            <div className="space-y-4 text-xs">

              {/* Delivery Format Toggle: Virtual vs Physical */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                <label className="block font-black text-slate-800 text-[11px] uppercase tracking-wider">
                  2. Delivery Mode: Virtual vs Physical Location *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('physical')}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                      deliveryMode === 'physical'
                        ? 'border-orange-500 bg-orange-50/70 text-orange-950 ring-2 ring-orange-200 shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                    }`}
                  >
                    <div className={`p-2 rounded-lg ${deliveryMode === 'physical' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-extrabold text-xs block">🏫 In-Person Physical Venue</span>
                      <span className="text-[11px] opacity-80 block mt-0.5">Held at studio, auditorium, park, or classroom</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMode('virtual')}
                    className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                      deliveryMode === 'virtual'
                        ? 'border-blue-500 bg-blue-50/70 text-blue-950 ring-2 ring-blue-200 shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                    }`}
                  >
                    <div className={`p-2 rounded-lg ${deliveryMode === 'virtual' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      <Video className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-extrabold text-xs block">💻 Virtual / Online</span>
                      <span className="text-[11px] opacity-80 block mt-0.5">Google Chat & Google Meet live interactive session</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Title Field */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {itemCategoryType === 'classes' ? 'Class Title *' : itemCategoryType === 'activity' ? 'Activity Title *' : 'Event Title *'}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    itemCategoryType === 'classes' 
                      ? "e.g. Master Coding in Scratch: Beginner Game Dev Bootcamp"
                      : itemCategoryType === 'activity'
                      ? "e.g. Saturday Clay Pottery & Nature Canvas Painting"
                      : "e.g. Annual Neighborhood Kids Carnival & Magic Festival"
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                />
              </div>

              {/* Category & Target Age Range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Category Tag
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white text-xs"
                  >
                    <option value="Event">Event</option>
                    <option value="Class">Class / Workshop</option>
                    <option value="Activity">Activity</option>
                    <option value="Competition">Competition</option>
                    {customCategories.map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Target Age Range *
                  </label>
                  <input
                    type="text"
                    value={targetAgeRange}
                    onChange={(e) => setTargetAgeRange(e.target.value)}
                    placeholder="e.g. 4 - 9 Years"
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                  />
                </div>
              </div>

              {/* EVENT START DATE & EVENT END DATE */}
              <div className="p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200/80 space-y-2">
                <div className="flex items-center gap-1.5 text-amber-900 font-bold text-[11px]">
                  <CalendarRange className="w-3.5 h-3.5 text-orange-600" />
                  <span>Event Schedule Dates (Start & End Date) *</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1 text-[11px]">
                      Event Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      min={todayStr}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (!endDate || new Date(endDate) < new Date(e.target.value)) {
                          setEndDate(e.target.value);
                        }
                      }}
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1 text-[11px]">
                      Event End Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      min={startDate || todayStr}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none bg-white text-xs"
                    />
                  </div>
                </div>
                <div className="text-[10px] text-slate-500">
                  {startDate === endDate 
                    ? `Single-day event on ${startDate}` 
                    : `Multi-day schedule spanning from ${startDate} to ${endDate}`}
                </div>
              </div>

              {/* Timing */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Session Timings / Slot Hours *
                </label>
                <input
                  type="text"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  placeholder="e.g. 10:00 AM - 12:30 PM (or Every Sat & Sun 4:00 PM)"
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                />
              </div>

              {/* VIRTUAL DELIVERY FIELDS: Google Chat Link & Online Room Setup */}
              {deliveryMode === 'virtual' ? (
                <div className="p-4 bg-blue-50/70 rounded-2xl border border-blue-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-blue-950 font-bold">
                      <Video className="w-4 h-4 text-blue-600" />
                      <span>Virtual Google Chat / Google Meet Integration *</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.open('https://meet.google.com/new', '_blank')}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[10px] flex items-center gap-1 shadow-xs"
                      title="Open Google Meet to generate a new meeting room URL"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Create Google Room</span>
                    </button>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Google Chat / Meet Room Link *
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Link2 className="w-3.5 h-3.5 text-blue-500" />
                      </div>
                      <input
                        type="url"
                        required
                        value={googleChatLink}
                        onChange={(e) => setGoogleChatLink(e.target.value)}
                        placeholder="https://meet.google.com/abc-defg-hij or https://chat.google.com/room/..."
                        className="w-full pl-9 p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white text-xs font-mono"
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      This link is strictly shared with verified parents once tickets are purchased or registration is approved.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Virtual Platform
                      </label>
                      <select
                        value={virtualPlatform}
                        onChange={(e) => setVirtualPlatform(e.target.value)}
                        className="w-full p-2 rounded-xl border border-slate-300 bg-white text-xs"
                      >
                        <option value="Google Meet">Google Meet</option>
                        <option value="Google Chat">Google Chat Room</option>
                        <option value="Zoom">Zoom Meeting</option>
                        <option value="Microsoft Teams">Microsoft Teams</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Passcode / Room Code (Optional)
                      </label>
                      <input
                        type="text"
                        value={virtualMeetingDetails}
                        onChange={(e) => setVirtualMeetingDetails(e.target.value)}
                        placeholder="e.g. VERNUNT2026 or join 5 mins early"
                        className="w-full p-2 rounded-xl border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                /* PHYSICAL DELIVERY FIELDS */
                <div className="space-y-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Venue & Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Indiranagar Community Center, 100ft Road, Bengaluru"
                      className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Landmark / Room / Floor
                      </label>
                      <input
                        type="text"
                        value={venueDetails}
                        onChange={(e) => setVenueDetails(e.target.value)}
                        placeholder="e.g. 2nd Floor, Hall B, Next to Metro"
                        className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Google Maps Location URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={googleMapsUrl}
                        onChange={(e) => setGoogleMapsUrl(e.target.value)}
                        placeholder="https://maps.app.goo.gl/..."
                        className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* DYNAMIC FIELDS: CLASSES SPECIFIC */}
              {itemCategoryType === 'classes' && (
                <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-200 space-y-3">
                  <div className="flex items-center gap-1.5 text-blue-900 font-bold text-xs">
                    <BookOpen className="w-4 h-4 text-blue-600" />
                    <span>Classes Category, Sub-Category &amp; Curriculum Details</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Class Category *
                      </label>
                      <select
                        value={classCategory}
                        onChange={(e) => {
                          const nextCat = e.target.value;
                          setClassCategory(nextCat);
                          const found = CLASS_CATEGORIES.find((c) => c.label === nextCat);
                          if (found) {
                            setClassSubCategory(found.subCategories[0]);
                            setCategory(nextCat);
                            if (!subjectSkill.trim()) setSubjectSkill(found.subCategories[0]);
                          }
                        }}
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs font-semibold"
                      >
                        {CLASS_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.label}>
                            {cat.emoji} {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Class Sub-Category *
                      </label>
                      <select
                        value={classSubCategory}
                        onChange={(e) => {
                          setClassSubCategory(e.target.value);
                          setSubjectSkill(e.target.value);
                        }}
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs font-semibold"
                      >
                        {(CLASS_CATEGORIES.find((c) => c.label === classCategory)?.subCategories || []).map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Subject / Skill Taught *
                      </label>
                      <input
                        type="text"
                        value={subjectSkill}
                        onChange={(e) => setSubjectSkill(e.target.value)}
                        placeholder="e.g. Python Coding, Vedic Math, Karate, Chess"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Batch Schedule & Frequency
                      </label>
                      <input
                        type="text"
                        value={batchSchedule}
                        onChange={(e) => setBatchSchedule(e.target.value)}
                        placeholder="e.g. Every Sat & Sun (8 Weeks Course)"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Max Students per Batch
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={batchSize}
                        onChange={(e) => setBatchSize(Number(e.target.value))}
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Prerequisites & Materials Provided
                      </label>
                      <input
                        type="text"
                        value={prerequisites}
                        onChange={(e) => setPrerequisites(e.target.value)}
                        placeholder="e.g. Worksheets provided, bring laptop"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* DYNAMIC FIELDS: ACTIVITY & SPORTS COURT BOOKING */}
              {itemCategoryType === 'activity' && (
                <div className="space-y-3">
                  {/* Activity Sub-Type Switch: General Activity vs Sports Court Booking */}
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-black uppercase text-emerald-900 block">
                        Activity Listing Type
                      </span>
                      <span className="text-[10px] text-emerald-800">
                        List sports camps/workshops or hourly tennis, football &amp; sports court bookings
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-white rounded-xl border border-emerald-200 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setActivitySubType('general');
                          setCategory('Activity');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          activitySubType === 'general'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        🏊 Sports / Camp
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivitySubType('sports_court');
                          setDeliveryMode('physical');
                          applyCourtSportDefaults(courtSportType);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          activitySubType === 'sports_court'
                            ? 'bg-teal-700 text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        🎾 Court Booking
                      </button>
                    </div>
                  </div>

                  {activitySubType === 'sports_court' ? (
                    <div className="p-4 bg-teal-50/60 rounded-2xl border border-teal-200 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-teal-950 font-black text-xs">
                          <Trophy className="w-4 h-4 text-teal-700" />
                          <span>Sports Court Booking Details (Tennis, Football &amp; More)</span>
                        </div>
                        <span className="text-[10px] font-bold bg-white text-teal-800 border border-teal-200 px-2 py-0.5 rounded-full">
                          Listed Under Activities
                        </span>
                      </div>

                      {/* Sport Category & Court Sub-Type */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Sport Category *
                          </label>
                          <select
                            value={courtSportType}
                            onChange={(e) => applyCourtSportDefaults(e.target.value as SportsCourtDetails['sportType'])}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs font-semibold"
                          >
                            {SPORTS_COURT_CATEGORIES.map((sc) => (
                              <option key={sc.sportType} value={sc.sportType}>
                                {sc.emoji} {sc.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Court Sub-Category *
                          </label>
                          <select
                            value={courtSubType}
                            onChange={(e) => setCourtSubType(e.target.value)}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs font-semibold"
                          >
                            {(SPORTS_COURT_CATEGORIES.find((c) => c.sportType === courtSportType)?.subTypes || []).map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Surface, Environment & Courts Count */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Surface Type</label>
                          <select
                            value={courtSurfaceType}
                            onChange={(e) => setCourtSurfaceType(e.target.value)}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          >
                            {COURT_SURFACE_OPTIONS.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Setting</label>
                          <select
                            value={courtEnvironment}
                            onChange={(e) => setCourtEnvironment(e.target.value as 'Indoor' | 'Outdoor' | 'Covered Outdoor')}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          >
                            <option value="Outdoor">Outdoor</option>
                            <option value="Indoor">Indoor</option>
                            <option value="Covered Outdoor">Covered Outdoor</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">No. of Courts</label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={courtsCount}
                            onChange={(e) => setCourtsCount(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Max Players</label>
                          <input
                            type="number"
                            min={1}
                            max={40}
                            value={maxPlayersPerCourt}
                            onChange={(e) => setMaxPlayersPerCourt(Math.max(1, Number(e.target.value) || 2))}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>

                      {/* Pricing & Slot Duration */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Slot Duration</label>
                          <select
                            value={slotDurationMinutes}
                            onChange={(e) => setSlotDurationMinutes(Number(e.target.value) as 30 | 60 | 90 | 120)}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          >
                            <option value={30}>30 Mins</option>
                            <option value={60}>60 Mins (1 Hr)</option>
                            <option value={90}>90 Mins</option>
                            <option value={120}>120 Mins (2 Hrs)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Standard Rate (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={courtHourlyRate}
                            onChange={(e) => setCourtHourlyRate(Math.max(0, Number(e.target.value) || 0))}
                            placeholder="e.g. 600"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Peak / Light Rate (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={courtPeakRate}
                            onChange={(e) => setCourtPeakRate(e.target.value)}
                            placeholder="e.g. 800"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Open Days</label>
                          <input
                            type="text"
                            value={courtOpenDays}
                            onChange={(e) => setCourtOpenDays(e.target.value)}
                            placeholder="Mon – Sun"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Peak Hours Window</label>
                          <input
                            type="text"
                            value={courtPeakHoursLabel}
                            onChange={(e) => setCourtPeakHoursLabel(e.target.value)}
                            placeholder="e.g. 6:00 PM – 10:00 PM & Weekends"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Operating Hours</label>
                          <input
                            type="text"
                            value={courtOperatingHours}
                            onChange={(e) => {
                              setCourtOperatingHours(e.target.value);
                              setTime(e.target.value);
                            }}
                            placeholder="e.g. 06:00 AM – 10:00 PM"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>

                      {/* Quick Toggles */}
                      <div className="flex flex-wrap gap-3 text-[11px] font-bold text-slate-700">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                          <input type="checkbox" checked={courtLighting} onChange={(e) => setCourtLighting(e.target.checked)} className="rounded text-teal-600" />
                          <span>Floodlights Available</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                          <input type="checkbox" checked={courtEquipRental} onChange={(e) => setCourtEquipRental(e.target.checked)} className="rounded text-teal-600" />
                          <span>Equipment Rental</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                          <input type="checkbox" checked={courtCoachingAddon} onChange={(e) => setCourtCoachingAddon(e.target.checked)} className="rounded text-teal-600" />
                          <span>Optional Coach Add-on</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                          <input type="checkbox" checked={courtInstantConfirm} onChange={(e) => setCourtInstantConfirm(e.target.checked)} className="rounded text-teal-600" />
                          <span>Instant Slot Confirmation</span>
                        </label>
                      </div>

                      {courtCoachingAddon && (
                        <div className="max-w-xs">
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Coach Add-On Extra Fee (₹/slot)</label>
                          <input
                            type="number"
                            min={0}
                            value={courtCoachingPrice}
                            onChange={(e) => setCourtCoachingPrice(e.target.value)}
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      )}

                      {courtEquipRental && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Equipment Rental Details</label>
                          <input
                            type="text"
                            value={courtEquipNote}
                            onChange={(e) => setCourtEquipNote(e.target.value)}
                            placeholder="e.g. Rackets ₹100/hr, Balls ₹150, Bibs free"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      )}

                      {/* Amenities Checklist */}
                      <div className="space-y-1.5">
                        <label className="block font-bold text-slate-700 text-[11px]">Court Amenities</label>
                        <div className="flex flex-wrap gap-1.5">
                          {COURT_AMENITIES_OPTIONS.map((amenity) => {
                            const selected = courtAmenities.includes(amenity);
                            return (
                              <button
                                key={amenity}
                                type="button"
                                onClick={() =>
                                  setCourtAmenities((prev) =>
                                    selected ? prev.filter((a) => a !== amenity) : [...prev, amenity]
                                  )
                                }
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                  selected
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-teal-400'
                                }`}
                              >
                                {selected ? '✓ ' : '+ '}{amenity}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bookable Time Slots Builder */}
                      <div className="space-y-2 p-3 bg-white rounded-xl border border-teal-200">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="font-bold text-slate-800 text-[11px]">
                            Available Court Time Slots ({recurringSlots.length})
                          </label>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => { setIsRecurring(true); setRecurringSlots(DEFAULT_COURT_TIME_SLOTS.morning); }}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-teal-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                            >
                              + Morning
                            </button>
                            <button
                              type="button"
                              onClick={() => { setIsRecurring(true); setRecurringSlots(DEFAULT_COURT_TIME_SLOTS.evening); }}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-teal-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                            >
                              + Evening
                            </button>
                            <button
                              type="button"
                              onClick={() => { setIsRecurring(true); setRecurringSlots(DEFAULT_COURT_TIME_SLOTS.fullDay); }}
                              className="px-2 py-0.5 rounded bg-teal-100 hover:bg-teal-200 text-[10px] font-bold text-teal-900 cursor-pointer"
                            >
                              Full Day
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {recurringSlots.map((slot, idx) => (
                            <span
                              key={`${slot}-${idx}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-50 text-teal-900 border border-teal-200 text-[10px] font-bold"
                            >
                              {slot}
                              <button
                                type="button"
                                onClick={() => setRecurringSlots((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>

                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newSlotInput}
                            onChange={(e) => setNewSlotInput(e.target.value)}
                            placeholder="Add custom slot e.g. 11:00 AM – 12:00 PM"
                            className="flex-1 p-2 rounded-lg border border-slate-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setIsRecurring(true);
                              handleAddRecurringSlot();
                            }}
                            className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Add Slot
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Court Rules &amp; Shoe Policy</label>
                          <input
                            type="text"
                            value={courtRulesPolicy}
                            onChange={(e) => setCourtRulesPolicy(e.target.value)}
                            placeholder="Non-marking shoes mandatory"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-[11px]">Cancellation / Reschedule Policy</label>
                          <input
                            type="text"
                            value={courtCancellationPolicy}
                            onChange={(e) => setCourtCancellationPolicy(e.target.value)}
                            placeholder="Free reschedule up to 6 hrs before"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-200 space-y-3">
                      <div className="flex items-center gap-1.5 text-emerald-900 font-bold text-xs">
                        <Palette className="w-4 h-4 text-emerald-600" />
                        <span>Activity &amp; Workshop Specific Details</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Activity Focus / Theme
                          </label>
                          <input
                            type="text"
                            value={activityTheme}
                            onChange={(e) => setActivityTheme(e.target.value)}
                            placeholder="e.g. Pottery, Obstacle Course, Sensory Play"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Supplies &amp; Equipment Provided
                          </label>
                          <input
                            type="text"
                            value={suppliesProvided}
                            onChange={(e) => setSuppliesProvided(e.target.value)}
                            placeholder="e.g. Clay, canvas, brushes, safety aprons"
                            className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          What Kids Should Bring
                        </label>
                        <input
                          type="text"
                          value={thingsToBring}
                          onChange={(e) => setThingsToBring(e.target.value)}
                          placeholder="e.g. Water bottle, change of clothes, comfortable sneakers"
                          className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* DYNAMIC FIELDS: EVENT SPECIFIC */}
              {itemCategoryType === 'event' && (
                <div className="p-4 bg-amber-50/50 rounded-2xl border border-amber-200 space-y-3">
                  <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs">
                    <Trophy className="w-4 h-4 text-amber-600" />
                    <span>Event Highlights & Experience</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Event Genre / Program Theme
                      </label>
                      <input
                        type="text"
                        value={eventGenre}
                        onChange={(e) => setEventGenre(e.target.value)}
                        placeholder="e.g. Kids Carnival, Sports Meet, Puppet Show"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Chief Guest / Star Performers
                      </label>
                      <input
                        type="text"
                        value={chiefGuest}
                        onChange={(e) => setChiefGuest(e.target.value)}
                        placeholder="e.g. Master Magician Raj, Olympic Coach"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Dress Code / Costume Theme
                      </label>
                      <input
                        type="text"
                        value={dressCode}
                        onChange={(e) => setDressCode(e.target.value)}
                        placeholder="e.g. Superhero costume, ethnic wear, casual"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Refreshments & Snacks Included
                      </label>
                      <input
                        type="text"
                        value={refreshmentsIncluded}
                        onChange={(e) => setRefreshmentsIncluded(e.target.value)}
                        placeholder="e.g. Complimentary healthy snack box & juice"
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Comprehensive Description Field + AI Catalog Assistant */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block font-bold text-slate-700">
                    {itemCategoryType === 'classes'
                      ? 'Class Description & Syllabus Outline *'
                      : itemCategoryType === 'activity'
                      ? 'Activity Description & Itinerary *'
                      : 'Event Description & Highlights *'}
                  </label>
                  <button
                    type="button"
                    onClick={handleAiAutoWriteEvent}
                    disabled={isAiAssisting}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className={`w-3 h-3 text-indigo-600 ${isAiAssisting ? 'animate-spin' : ''}`} />
                    <span>{isAiAssisting ? 'Writing with AI...' : 'Auto-Write Copy, Age & Tags (AI)'}</span>
                  </button>
                </div>
                {aiAssistMessage && (
                  <p className="text-[11px] text-emerald-700 font-semibold mb-1.5 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{aiAssistMessage}</span>
                  </p>
                )}
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    itemCategoryType === 'classes'
                      ? "Detail what students will learn, weekly modules, instructor credentials, teaching style, and tangible takeaways..."
                      : itemCategoryType === 'activity'
                      ? "Describe the fun games, challenges, hands-on activities, safety supervision, and parental involvement..."
                      : "Provide a complete overview of the event attractions, stage performances, stalls, family fun, and participation rules..."
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none text-xs"
                />
              </div>

            </div>
          )}

          {/* STEP 2: TICKET TIERS BUILDER */}
          {wizardStep === 'tickets' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 block">Multiple Passes & Ticket Pricing</span>
                  <span className="text-[11px] text-slate-500">Configure ticket passes, admission prices, and attendee limits.</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddTier}
                  className="px-3 py-1.5 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Pass Tier</span>
                </button>
              </div>

              <div className="space-y-3">
                {ticketTiers.map((tier, idx) => (
                  <div key={tier.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-orange-600 text-[11px]">Pass #{idx + 1}</span>
                      {ticketTiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTier(tier.id)}
                          className="text-rose-500 hover:text-rose-700 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-700 uppercase">Pass Tier Name</label>
                        <input
                          type="text"
                          value={tier.name}
                          onChange={(e) => handleUpdateTier(tier.id, 'name', e.target.value)}
                          placeholder="e.g. Standard Pass / VIP Pass"
                          className="w-full p-2 bg-white rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase">Price (₹ INR)</label>
                        <input
                          type="number"
                          min={0}
                          value={tier.price}
                          onChange={(e) => handleUpdateTier(tier.id, 'price', Number(e.target.value))}
                          className="w-full p-2 bg-white rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase">Total Capacity / Seats</label>
                        <input
                          type="number"
                          min={1}
                          value={tier.capacity}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            handleUpdateTier(tier.id, 'capacity', val);
                            handleUpdateTier(tier.id, 'remainingStock', val);
                          }}
                          className="w-full p-2 bg-white rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase">Max Tickets Per Family</label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={tier.maxPerOrder || 4}
                          onChange={(e) => handleUpdateTier(tier.id, 'maxPerOrder', Number(e.target.value))}
                          className="w-full p-2 bg-white rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase">What's Included</label>
                      <input
                        type="text"
                        value={tier.description || ''}
                        onChange={(e) => handleUpdateTier(tier.id, 'description', e.target.value)}
                        placeholder="e.g. Includes materials, refreshments, and participation medal"
                        className="w-full p-2 bg-white rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 3: SCHEDULE, IMAGES & TAGS */}
          {wizardStep === 'agenda' && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Banner Photo URL
                </label>
                <AestheticImageUploader
                  currentImageUrl={photoUrl}
                  onImageSelected={(url) => setPhotoUrl(url)}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Search & Discovery Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={tagsStr}
                  onChange={(e) => setTagsStr(e.target.value)}
                  placeholder="Weekend, Coding, Music, Art, Outdoor"
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-orange-500 focus:outline-none"
                />
              </div>

              {/* Schedule Agenda Timeline */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <span className="font-bold text-slate-800 block text-xs">Timeline / Program Schedule</span>
                {scheduleAgenda.map((item, idx) => (
                  <div key={item.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-orange-600 mr-2">{item.time}</span>
                      <span className="font-bold text-slate-800">{item.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScheduleAgenda(scheduleAgenda.filter(a => a.id !== item.id))}
                      className="text-slate-400 hover:text-rose-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {/* Add Agenda Item */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <input
                    type="text"
                    value={newAgendaTime}
                    onChange={(e) => setNewAgendaTime(e.target.value)}
                    placeholder="e.g. 11:00 AM"
                    className="p-2 bg-white rounded-lg border border-slate-300 text-xs"
                  />
                  <div className="col-span-2 flex gap-1.5">
                    <input
                      type="text"
                      value={newAgendaTitle}
                      onChange={(e) => setNewAgendaTitle(e.target.value)}
                      placeholder="e.g. Robotics Demo & Coding Race"
                      className="p-2 bg-white rounded-lg border border-slate-300 text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={handleAddAgendaItem}
                      className="px-3 py-2 bg-slate-900 text-white rounded-lg font-bold text-xs hover:bg-slate-800 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Wizard Controls: Available on ALL Steps */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>

              {wizardStep !== 'basics' && (
                <button
                  type="button"
                  onClick={() => setWizardStep(wizardStep === 'agenda' ? 'tickets' : 'basics')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  ← Back
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {wizardStep !== 'agenda' && (
                <button
                  type="button"
                  onClick={() => {
                    if (wizardStep === 'basics') {
                      if (!validateAllFields()) return;
                      setWizardStep('tickets');
                    } else if (wizardStep === 'tickets') {
                      setWizardStep('agenda');
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
                >
                  Next Step →
                </button>
              )}

              {/* Complete & Publish Button - ALWAYS ACCESSIBLE */}
              <button
                type="button"
                onClick={() => handleCompleteAndPublish()}
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white font-black text-xs shadow-md shadow-orange-600/25 transition active:scale-98 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4 text-white" />
                <span>
                  {isSubmitting 
                    ? 'Publishing...' 
                    : `Complete & Publish ${itemCategoryType === 'classes' ? 'Class' : itemCategoryType === 'activity' ? 'Activity' : 'Event'}`}
                </span>
              </button>
            </div>
          </div>

        </form>

      </div>
    </div>
  );
}
