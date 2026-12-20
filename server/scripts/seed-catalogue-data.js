// Real motorcycles with manufacturer-published specifications (checked December 2026 against
// Royal Enfield technical sheets, KTM, and Indian review sites). Photos are added separately with credits.
export const models = [
  {
    slug: 'royal-enfield-himalayan-450', brand: 'Royal Enfield', name: 'Himalayan 450', category: 'Adventure', body_style: 'adventure',
    engine_cc: 452, engine_type: 'Sherpa 450 — liquid-cooled single, 451.65 cc', power: '40.02 PS @ 8,000 rpm', torque: '40 Nm @ 5,500 rpm',
    weight: '196 kg kerb', tagline: 'Built for the high passes.',
    description: 'Royal Enfield’s liquid-cooled adventure tourer, with long-travel suspension, a 21-inch front wheel and a 17-litre tank.',
    colors: [{ name: 'Kaza Brown', hex: '#6B4A33' }, { name: 'Slate Himalayan Salt', hex: '#8E9AA3' }, { name: 'Hanle Black', hex: '#151515' }],
    is_featured: true, sort_order: 1,
  },
  {
    slug: 'ktm-390-duke', brand: 'KTM', name: '390 Duke', category: 'Naked', body_style: 'naked',
    engine_cc: 399, engine_type: 'Liquid-cooled single, 398.7 cc', power: '45 PS', torque: '39 Nm', weight: '168 kg kerb',
    tagline: 'The corner rocket, third generation.',
    description: 'The third-generation 390 Duke: a larger 399 cc engine, a new frame and a TFT dashboard with ride modes.',
    colors: [{ name: 'Electronic Orange', hex: '#F25C05' }, { name: 'Atlantic Blue', hex: '#1E3A64' }],
    is_featured: true, sort_order: 2,
  },
  {
    slug: 'royal-enfield-classic-350', brand: 'Royal Enfield', name: 'Classic 350', category: 'Retro', body_style: 'cruiser',
    engine_cc: 349, engine_type: 'Air-oil cooled single, 349 cc', power: '20.2 bhp @ 6,100 rpm', torque: '27 Nm @ 4,000 rpm',
    weight: '195 kg kerb', tagline: 'The thump that never went away.',
    description: 'A post-war-styled single on the J-platform: a smooth 349 cc engine, a 13-litre tank and a 805 mm seat.',
    colors: [{ name: 'Halcyon Green', hex: '#2F4A3A' }, { name: 'Signals Marsh Grey', hex: '#5E6155' }, { name: 'Dark Stealth Black', hex: '#141414' }],
    is_featured: true, sort_order: 3,
  },
  {
    slug: 'yamaha-r15-v4', brand: 'Yamaha', name: 'R15 V4', category: 'Supersport', body_style: 'sport',
    engine_cc: 155, engine_type: 'Liquid-cooled single, SOHC 4-valve with VVA', power: '18.4 PS @ 10,000 rpm', torque: '14.2 Nm @ 7,500 rpm',
    weight: '141 kg kerb', tagline: 'Track DNA in a 155 cc package.',
    description: 'A faired supersport with a deltabox frame, upside-down fork and variable valve actuation.',
    colors: [{ name: 'Racing Blue', hex: '#1846B5' }, { name: 'Metallic Red', hex: '#A3141C' }, { name: 'Dark Knight', hex: '#1A1A1D' }],
    is_featured: false, sort_order: 4,
  },
];
