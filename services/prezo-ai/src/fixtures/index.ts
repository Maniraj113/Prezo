// Sample content for mock mode only. Links are real, stable pages (homepages and PubMed searches).
// Every item is marked sample. Live mode replaces all of this with real retrieved items.
export const PUBMED_TOPICS: Record<string, string[]> = {
  Paediatrics: ['vitamin D supplementation in children', 'childhood immunization schedule India', 'oral rehydration therapy in children'],
  Diabetology: ['continuous glucose monitoring in type 2 diabetes', 'SGLT2 inhibitors in type 2 diabetes India', 'lifestyle and diabetes prevention India'],
}
export const DEFAULT_TOPICS = ['recent clinical practice updates']

export const pubmedSearchUrl = (topic: string) =>
  `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(topic)}&sort=date`

export const INTEREST_NEWS: Record<string, { name: string; url: string }> = {
  cricket: { name: 'ESPNcricinfo', url: 'https://www.espncricinfo.com/' },
  gaming: { name: 'IGN', url: 'https://www.ign.com/' },
  tech: { name: 'The Verge', url: 'https://www.theverge.com/' },
  travel: { name: 'Lonely Planet', url: 'https://www.lonelyplanet.com/' },
  fitness: { name: 'Healthline', url: 'https://www.healthline.com/' },
  football: { name: 'BBC Sport', url: 'https://www.bbc.com/sport/football' },
  music: { name: 'Rolling Stone', url: 'https://www.rollingstone.com/music/' },
  investments: { name: 'Moneycontrol', url: 'https://www.moneycontrol.com/' },
  startups: { name: 'YourStory', url: 'https://yourstory.com/' },
  movies: { name: 'IMDb', url: 'https://www.imdb.com/' },
  temples: { name: 'The Hindu', url: 'https://www.thehindu.com/' },
  heritage: { name: 'The Hindu', url: 'https://www.thehindu.com/' },
  history: { name: 'The Hindu', url: 'https://www.thehindu.com/' },
}
export const GENERAL_NEWS = { name: 'The Hindu', url: 'https://www.thehindu.com/' }
export const HEALTH_NEWS = { name: 'Ministry of Health and Family Welfare', url: 'https://main.mohfw.gov.in/' }

/** Official starting points by signal. Static in both modes: no network needed. */
export const OFFICIAL_BY_SIGNAL: Record<string, { title: string; name: string; url: string; snippet: string }[]> = {
  new_clinic: [
    { title: 'Doctor registration and ethics rules', name: 'National Medical Commission', url: 'https://www.nmc.org.in/', snippet: 'Registration and ethics information for doctors. A starting point: verify with the authority.' },
    { title: 'Health ministry notifications for clinics and hospitals', name: 'Ministry of Health and Family Welfare', url: 'https://main.mohfw.gov.in/', snippet: 'Central health notifications. Rules differ by state: verify with the authority.' },
    { title: 'Bio-medical waste information for clinics', name: 'Central Pollution Control Board', url: 'https://cpcb.nic.in/', snippet: 'Bio-medical waste information relevant to clinics. A starting point: verify with the authority.' },
  ],
  expansion: [
    { title: 'Health ministry notifications for clinics and hospitals', name: 'Ministry of Health and Family Welfare', url: 'https://main.mohfw.gov.in/', snippet: 'Central health notifications. Rules differ by state: verify with the authority.' },
  ],
}
