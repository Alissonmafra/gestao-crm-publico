export const LEAD_SOURCES = [
  'Meta Ads',
  'Google Ads',
  'TikTok Ads',
  'YouTube Ads',
  'Tráfego Orgânico',
  'Orgânico - Instagram',
  'Orgânico - WhatsApp',
  'Indicação',
  'Direto',
  'Não informado',
] as const;

export type LeadSource = typeof LEAD_SOURCES[number];

export function mapLeadSourceFromUtm(
  utm_source?: string | null, 
  utm_medium?: string | null
): LeadSource {
  const s = (utm_source || '').toLowerCase();
  const m = (utm_medium || '').toLowerCase();

  if ((s.includes('facebook') || s.includes('instagram') || s.includes('meta') || s.includes('fb')) 
      && (m.includes('cpc') || m.includes('paid') || m.includes('social') || m.includes('paidsocial'))) {
    return 'Meta Ads';
  }

  if (s.includes('google') && (m.includes('cpc') || m.includes('search') || m.includes('display') || m.includes('pmax'))) {
    return 'Google Ads';
  }

  if (s.includes('tiktok')) {
    return 'TikTok Ads';
  }

  if (s.includes('youtube')) {
    return 'YouTube Ads';
  }

  if (m.includes('organic') || s.includes('organic')) {
    return 'Tráfego Orgânico';
  }

  if (s.includes('referral') || s.includes('indicacao') || s.includes('indicação')) {
    return 'Indicação';
  }

  if (s === '(direct)' || s === 'direct') {
    return 'Direto';
  }

  return 'Não informado';
}
