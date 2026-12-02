// Who the site is about, for search engines: the homepage's structured data (schema.org
// ProfilePage with a Person) and the profiles it links. The visible profile links on the page
// come from the same `sameAs` list, so the two can never disagree.
export const site = 'https://ajmalkhidri.com/';
// The portrait's filename names who is in it, for image search.
export const portrait = { url: 'https://ajmalkhidri.com/ajmal-khidri.jpg', src: '/ajmal-khidri.jpg', width: 800, height: 800 };

export const paper = {
  title: 'Design requirements and technology gaps for a hand-held confined-plasma cutting blade',
  doi: 'https://doi.org/10.5281/zenodo.24760123',
  pdf: '/papers/khidri-2026-plasma-blade.pdf',
  year: 2026
};

export const profilePage = {
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  url: 'https://ajmalkhidri.com/',
  mainEntity: {
    '@type': 'Person',
    '@id': 'https://ajmalkhidri.com/#person',
    name: 'Ajmal Khidri',
    alternateName: ['Aj Khidri', 'Ajmal Ali Khidri'],
    url: 'https://ajmalkhidri.com/',
    image: 'https://ajmalkhidri.com/ajmal-khidri.jpg',
    jobTitle: 'Computer Science Student & Robotics Software Developer',
    affiliation: [
      { '@type': 'CollegeOrUniversity', name: 'University of Calgary', url: 'https://www.ucalgary.ca/' },
      { '@type': 'Organization', name: 'WayBionic Robotics', url: 'https://www.waybionic.com/' }
    ],
    address: { '@type': 'PostalAddress', addressLocality: 'Calgary', addressRegion: 'AB', addressCountry: 'CA' },
    identifier: { '@type': 'PropertyValue', propertyID: 'ORCID', value: '0009-0001-6626-3407' },
    sameAs: [
      'https://www.linkedin.com/in/ajmal-khidri',
      'https://github.com/aj0khi',
      'https://devpost.com/aj0khi',
      'https://orcid.org/0009-0001-6626-3407'
    ]
  },
  hasPart: [{
    '@type': 'ScholarlyArticle',
    headline: 'Design requirements and technology gaps for a hand-held confined-plasma cutting blade',
    author: { '@id': 'https://ajmalkhidri.com/#person' },
    datePublished: '2026-12-02',
    identifier: 'https://doi.org/10.5281/zenodo.24760123',
    url: 'https://doi.org/10.5281/zenodo.24760123'
  }]
};

// The visible "find me elsewhere" row, in the same order as `sameAs`.
const names = ['LinkedIn', 'GitHub', 'Devpost', 'ORCID'];
export const profiles = profilePage.mainEntity.sameAs.map((url, i) => ({ name: names[i], url }));
