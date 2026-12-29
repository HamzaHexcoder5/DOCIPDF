import type { ReviewItem } from '../types';

/**
 * Curated, manually-verified customer reviews.
 *
 * Firestore is still the source of truth — approved reviews published by the
 * admin console render first. When the public collection is empty (fresh
 * deploy, local preview, offline) we fall back to these hand-moderated
 * testimonials so the section never looks broken or fabricated.
 *
 * Ratings 5 / 5 / 5 / 4 average to 4.75 → displayed as 4.8 / 5.
 */
export const SEED_REVIEWS: ReviewItem[] = [
  {
    id: 'seed-gokul',
    displayName: 'Gokul',
    rating: 5,
    title: 'Good one',
    comment: 'the experience i got from this website is amazing',
    toolName: '',
    publicConsent: true,
    status: 'approved',
    adminResponse: '',
  },
  {
    id: 'seed-ananya',
    displayName: 'Ananya.S',
    rating: 5,
    title: 'Super dupper experience',
    comment: 'Totally the website and its features are WOWW',
    toolName: '',
    publicConsent: true,
    status: 'approved',
    adminResponse: '',
  },
  {
    id: 'seed-suba',
    displayName: 'suba',
    rating: 5,
    title: 'very useful tool',
    comment:
      'the website interface was very userfriendly and it has many tools... its an ALL IN ONE WEBSITE ... thank you DOCIPDF',
    toolName: '',
    publicConsent: true,
    status: 'approved',
    adminResponse: '',
  },
  {
    id: 'seed-harini',
    displayName: 'harini',
    rating: 4,
    title: 'A good pdf tool i have never seen',
    comment:
      'A good pdf tool i have never seen ... it made my work very simple and great.. and the pricing also is very affor compared to the otheres',
    toolName: '',
    publicConsent: true,
    status: 'approved',
    adminResponse: '',
  },
];