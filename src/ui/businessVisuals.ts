import type { BusinessType } from '../data/types';

export const BUSINESS_LETTER: Record<BusinessType, string> = {
  cafe: 'К',
  shop: 'М',
  hotel: 'О',
  bakery: 'П',
  bar: 'Б',
};

export const BUSINESS_MAP_COLOR: Record<BusinessType, string> = {
  cafe: '#e2b065',
  shop: '#b9cd84',
  hotel: '#a9c7df',
  bakery: '#d9a05b',
  bar: '#8fd3c7',
};
