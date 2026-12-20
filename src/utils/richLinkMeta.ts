/**
 * Rich Link Preview & Smart Clipboard helpers for Vernunt.
 * Keeps document.title, OpenGraph, Twitter Card, and canonical tags in sync
 * across products, events, blogs, guides, swap/rent listings, and all SPA tabs,
 * so pasted/shared links appear as clean "[icon] Title" chips in ChatGPT,
 * WhatsApp, Slack, Gmail, and mobile clipboards.
 */

export interface RichLinkMeta {
  title: string;
  description?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article' | 'product';
}

const DEFAULT_ORIGIN = 'https://app.vernunt.com';
const DEFAULT_TITLE = 'Vernunt – Kids Store, Toy Swap & Events';
const DEFAULT_DESCRIPTION =
  'Shop curated non-toxic kids toys, swap or rent pre-owned kids gear with zero fees, and book verified Bengaluru kids events and classes on Vernunt.';
const DEFAULT_IMAGE = `${DEFAULT_ORIGIN}/vernunt-logo.png`;

const TAB_RICH_META: Record<string, RichLinkMeta> = {
  home: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: `${DEFAULT_ORIGIN}/`,
    type: 'website',
  },
  store: {
    title: 'Vernunt Store – Montessori Toys & Kids Essentials',
    description:
      'Shop curated non-toxic Montessori toys, kids books, organic nutrition, and STEM activity kits on Vernunt.',
    url: `${DEFAULT_ORIGIN}/store`,
    type: 'website',
  },
  swap_rent: {
    title: 'Swap & Rent Kids Gear | Vernunt',
    description:
      'Swap, rent monthly, or buy pre-owned kids toys, books, cycles, and strollers from verified Bengaluru families with ₹0 listing fees.',
    url: `${DEFAULT_ORIGIN}/swap-rent`,
    type: 'website',
  },
  events: {
    title: 'Kids Events & Workshops | Vernunt',
    description:
      'Book verified weekend kids events, pottery workshops, robotics camps, swimming classes, and hobby sessions in Bengaluru.',
    url: `${DEFAULT_ORIGIN}/events`,
    type: 'website',
  },
  knowledge: {
    title: 'Parenting Guides & Blogs | Vernunt',
    description:
      'Browse 1,000+ evidence-based parenting guides, nutrition blueprints, screen-free activities, and early childhood articles.',
    url: `${DEFAULT_ORIGIN}/knowledge`,
    type: 'website',
  },
  parks: {
    title: 'Kids Parks & Play Spaces | Vernunt',
    description:
      'Discover kid-friendly parks, playgrounds, and verified parent playdate meetups across Bengaluru.',
    url: `${DEFAULT_ORIGIN}/parks`,
    type: 'website',
  },
  radar: {
    title: 'Playdate Radar | Vernunt',
    description:
      'Connect safely with verified neighborhood parents for real-world kids playdates and screen-free play.',
    url: `${DEFAULT_ORIGIN}/playtime`,
    type: 'website',
  },
  daycare: {
    title: 'Daycare & Babysitting | Vernunt',
    description:
      'Find verified drop-in babysitters, playhomes, and certified Montessori daycare centers near you.',
    url: `${DEFAULT_ORIGIN}/daycare`,
    type: 'website',
  },
  portfolio: {
    title: 'Educator & Childcare Portfolios | Vernunt',
    description:
      'Explore verified childcare professionals, tutors, art coaches, and Montessori educators on Vernunt.',
    url: `${DEFAULT_ORIGIN}/portfolios`,
    type: 'website',
  },
  groups: {
    title: 'Parent Community Groups | Vernunt',
    description:
      'Join safe neighborhood moms, dads, and parenting circles across Bengaluru on Vernunt.',
    url: `${DEFAULT_ORIGIN}/groups`,
    type: 'website',
  },
  planner: {
    title: 'Playdate Planner | Vernunt',
    description:
      'Coordinate group play sessions, park meetups, and family co-op schedules with neighborhood parents.',
    url: `${DEFAULT_ORIGIN}/planner`,
    type: 'website',
  },
  referral: {
    title: 'Refer & Earn Free Access | Vernunt',
    description:
      'Invite neighborhood parents and unlock free Vernunt membership access and reward credits.',
    url: `${DEFAULT_ORIGIN}/referral`,
    type: 'website',
  },
  pricing: {
    title: 'Membership Pricing | Vernunt',
    description:
      'Explore Vernunt Store, ₹0 fee Swap & Rent listings, and Annual VIP Club pass benefits.',
    url: `${DEFAULT_ORIGIN}/pricing`,
    type: 'website',
  },
  safety: {
    title: 'Family Safety Matrix | Vernunt',
    description:
      'Learn how Vernunt protects families with Aadhaar DigiLocker verification, OTP security, and location privacy.',
    url: `${DEFAULT_ORIGIN}/safety`,
    type: 'website',
  },
  host: {
    title: 'Event Host Portal | Vernunt',
    description:
      'Create, manage, and promote verified kids events, classes, and workshops on Vernunt.',
    url: `${DEFAULT_ORIGIN}/host`,
    type: 'website',
  },
  vendor: {
    title: 'Vendor Seller Portal | Vernunt',
    description:
      'Manage your kids brand catalog, orders, and payouts on Vernunt Store.',
    url: `${DEFAULT_ORIGIN}/vendors`,
    type: 'website',
  },
  care: {
    title: 'Care & Daycare Partner Portal | Vernunt',
    description:
      'Onboard your daycare, playhome, or childcare center with verified families on Vernunt.',
    url: `${DEFAULT_ORIGIN}/care`,
    type: 'website',
  },
  billing: {
    title: 'Billing & Orders | Vernunt',
    description: 'View your Vernunt orders, bookings, receipts, and membership billing details.',
    url: `${DEFAULT_ORIGIN}/pricing`,
    type: 'website',
  },
};

function setOrUpdateMetaTag(nameOrProp: string, value: string, isProperty = false): void {
  if (typeof document === 'undefined' || !value) return;
  const selector = isProperty ? `meta[property="${nameOrProp}"]` : `meta[name="${nameOrProp}"]`;
  let tag = document.querySelector(selector);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(isProperty ? 'property' : 'name', nameOrProp);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', value);
}

function setOrUpdateCanonical(url: string): void {
  if (typeof document === 'undefined' || !url) return;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function resolveAbsoluteUrl(rawUrl: string | undefined, fallback: string): string {
  if (!rawUrl || !rawUrl.trim()) return fallback;
  const trimmed = rawUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('data:')) return fallback;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : DEFAULT_ORIGIN;
  return `${origin}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

export function getRichMetaForPathOrTab(pathname: string, activeTab?: string): RichLinkMeta {
  const cleanPath = String(pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';

  if (cleanPath === '/store') return TAB_RICH_META.store;
  if (cleanPath === '/swap-rent') return TAB_RICH_META.swap_rent;
  if (cleanPath === '/events') return TAB_RICH_META.events;
  if (cleanPath === '/knowledge' || cleanPath === '/guides') return TAB_RICH_META.knowledge;
  if (cleanPath === '/blog' || cleanPath === '/blogs') {
    return {
      title: 'Parenting Blogs & Stories | Vernunt',
      description:
        'Read practical parenting blogs, kids activities, toy reviews, and Bengaluru family guides on Vernunt.',
      url: `${DEFAULT_ORIGIN}${cleanPath}`,
      type: 'website',
    };
  }
  if (cleanPath === '/parks') return TAB_RICH_META.parks;
  if (cleanPath === '/playtime') return TAB_RICH_META.radar;
  if (cleanPath === '/daycare' || cleanPath === '/babysitting') return TAB_RICH_META.daycare;
  if (cleanPath === '/portfolios') return TAB_RICH_META.portfolio;
  if (cleanPath === '/groups') return TAB_RICH_META.groups;
  if (cleanPath === '/planner') return TAB_RICH_META.planner;
  if (cleanPath === '/referral') return TAB_RICH_META.referral;
  if (cleanPath === '/pricing') return TAB_RICH_META.pricing;
  if (cleanPath === '/safety') return TAB_RICH_META.safety;
  if (cleanPath === '/host') return TAB_RICH_META.host;
  if (cleanPath === '/vendors') return TAB_RICH_META.vendor;
  if (cleanPath === '/care') return TAB_RICH_META.care;
  if (cleanPath === '/legal/privacy') {
    return {
      title: 'Privacy Policy | Vernunt',
      description: 'Read Vernunt privacy, child safety, and DPDP Act 2023 data protection policy.',
      url: `${DEFAULT_ORIGIN}/legal/privacy`,
      type: 'website',
    };
  }
  if (cleanPath === '/legal/terms') {
    return {
      title: 'Terms of Service | Vernunt',
      description: 'Terms and conditions for Vernunt Store, Swap & Rent, Events, and Parenting Community.',
      url: `${DEFAULT_ORIGIN}/legal/terms`,
      type: 'website',
    };
  }

  const catMatch = cleanPath.match(/^\/store\/category\/([^/?#]+)$/);
  if (catMatch) {
    const label = decodeURIComponent(catMatch[1])
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: `${label} | Vernunt Store`,
      description: `Shop curated ${label.toLowerCase()} for kids on Vernunt Store.`,
      url: `${DEFAULT_ORIGIN}${cleanPath}`,
      type: 'website',
    };
  }

  const areaMatch = cleanPath.match(/^\/bengaluru\/([^/?#]+)$/);
  if (areaMatch) {
    const area = decodeURIComponent(areaMatch[1])
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: `Kids Toys, Events & Playdates in ${area} | Vernunt`,
      description: `Discover kids toys, swap/rent gear, weekend events, and parenting guides in ${area}, Bengaluru.`,
      url: `${DEFAULT_ORIGIN}${cleanPath}`,
      type: 'website',
    };
  }

  if (activeTab && TAB_RICH_META[activeTab]) {
    return TAB_RICH_META[activeTab];
  }

  return TAB_RICH_META.home;
}

export function updatePageMetadata(meta: RichLinkMeta): void {
  if (typeof document === 'undefined') return;
  const cleanTitle = String(meta.title || DEFAULT_TITLE).trim();
  const cleanDesc = String(meta.description || DEFAULT_DESCRIPTION).trim().slice(0, 260);
  const currentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${window.location.search}`
      : DEFAULT_ORIGIN;
  const canonicalUrl = resolveAbsoluteUrl(meta.url, currentUrl);
  const ogImage = resolveAbsoluteUrl(meta.image, DEFAULT_IMAGE);
  const ogType = meta.type || 'website';

  document.title = cleanTitle;
  setOrUpdateMetaTag('title', cleanTitle);
  setOrUpdateMetaTag('description', cleanDesc);
  setOrUpdateMetaTag('og:title', cleanTitle, true);
  setOrUpdateMetaTag('og:description', cleanDesc, true);
  setOrUpdateMetaTag('og:url', canonicalUrl, true);
  setOrUpdateMetaTag('og:type', ogType, true);
  setOrUpdateMetaTag('og:image', ogImage, true);
  setOrUpdateMetaTag('twitter:title', cleanTitle);
  setOrUpdateMetaTag('twitter:description', cleanDesc);
  setOrUpdateMetaTag('twitter:image', ogImage);
  setOrUpdateCanonical(canonicalUrl);
}

function escapeHtmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Copies both rich HTML (<a href="url">Title</a>) and plain URL text to clipboard,
 * so pasting into ChatGPT, Gmail, Slack, Notion, WhatsApp Web, or Google Docs renders
 * as a clean clickable title chip instead of a long messy URL.
 */
export async function copyRichLink(url: string, title: string): Promise<boolean> {
  const cleanUrl = String(url || '').trim();
  const cleanTitle = String(title || cleanUrl).trim();
  if (!cleanUrl) return false;

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      const safeHref = escapeHtmlAttr(cleanUrl);
      const safeText = escapeHtmlAttr(cleanTitle);
      const htmlBlob = new Blob([`<a href="${safeHref}">${safeText}</a>`], { type: 'text/html' });
      const textBlob = new Blob([cleanUrl], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        }),
      ]);
      return true;
    }
  } catch {
    // Fall back to plain text copy if browser restricts ClipboardItem
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(cleanUrl);
      return true;
    }
  } catch {
    // Fall back to textarea execCommand below
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = cleanUrl;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
