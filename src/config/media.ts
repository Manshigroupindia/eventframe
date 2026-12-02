/**
 * Centralized media registry for EventFrame.
 *
 * Phase 1 uses curated local assets stored in /public/images/.
 * In Phase 2, swap these paths with Cloudinary delivery URLs.
 */
export const MEDIA_ASSETS = {
  heroPhotographer: '/images/hero-photographer.jpg',
  howPhotographer: '/images/how-photographer.jpg',
  aboutGear: '/images/about-gear.jpg',
  events: {
    pageant: '/images/event-pageant.jpg',
    beauty: '/images/event-beauty.jpg',
    runway: '/images/event-runway.jpg',
    summit: '/images/event-summit.jpg',
    gala: '/images/event-gala.jpg',
  },
  gallery: {
    candidCouple: '/images/gallery-1.jpg',
    redCarpetPortrait: '/images/gallery-2.jpg',
    pageantStage: '/images/event-pageant.jpg',
    runwaySpotlight: '/images/event-runway.jpg',
    galaBallroom: '/images/event-gala.jpg',
    summitStage: '/images/event-summit.jpg',
    beautyShowcase: '/images/event-beauty.jpg',
  },
} as const;
