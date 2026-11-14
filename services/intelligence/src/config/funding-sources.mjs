const oifRules = 'https://www.imagesfrancophones.org/soutiens/fonds-image-de-la-francophonie/';
const berlinale = 'https://www.berlinale.de/en/wcf/';
const iff = 'https://iffr.com/en/hubert-bals-fund/funding-schemes';
const ibf = 'https://professionals.idfa.nl/en/training-funding/funding/fonds-idfa-bertha-classic/';
const cncPath = '/professionnels/aides-et-financements/multi-sectoriel/production/aide-aux-cinemas-du-monde_190862';
const indexed = (id = null) => ({ programId: id, directory: true });
const program = (programId) => ({ programId, directory: false });

export const fundingSources = [
  {
    id: 'oif',
    organization: 'Organisation internationale de la Francophonie',
    entries: [
      'https://www.francophonie.org/industries-culturelles-les-appels-a-projets-2026-8384',
      oifRules + 'reglement',
    ],
    classify({ hostname, pathname }) {
      if (hostname === 'www.francophonie.org' && pathname === '/industries-culturelles-les-appels-a-projets-2026-8384') {
        return indexed('fonds-image');
      }
      if (hostname === 'www.imagesfrancophones.org') {
        const base = new URL(oifRules).pathname;
        if (pathname === base.slice(0, -1) || pathname.startsWith(base) ||
            /^\/downloads\/[^/]*fonds[_-]image[_-]francophonie[^/]*(?:reglement|notice)[^/]*\.pdf$/i.test(pathname)) {
          return program('fonds-image');
        }
      }
      return null;
    },
  },
  {
    id: 'afac',
    organization: 'Arab Fund for Arts and Culture',
    entries: ['https://www.arabculturefund.org/Programs/7/'],
    classify({ hostname, pathname }) {
      if (!['www.arabculturefund.org', 'arabculturefund.org'].includes(hostname)) return null;
      const id = /^\/Programs\/(\d+)\/?$/.exec(pathname)?.[1];
      return id === '7' ? program('documentary-film') :
        id ? { ...program('program-' + id), requiresFormatEvidence: true } : null;
    },
  },
  {
    id: 'idfa',
    organization: 'IDFA Bertha Fund',
    entries: [ibf],
    classify({ hostname, pathname }) {
      if (hostname === 'professionals.idfa.nl' &&
          /^\/(?:en|nl)\/training-funding\/funding\/(?:fonds-idfa-bertha-classic|ibf-classic)(?:\/|$)/i.test(pathname)) {
        return program('ibf-classic');
      }
      if (hostname === 'cdn2.assets-servd.host' &&
          /^\/idfa-cms\/production\/uploads\/Professionals-Training-and-Funding\/IBF-Classic-[^/]+\.pdf$/i.test(pathname)) {
        return program('ibf-classic');
      }
      return null;
    },
  },
  {
    id: 'berlinale',
    organization: 'Berlinale World Cinema Fund',
    entries: [
      berlinale + 'home/welcome.html',
      berlinale + 'funding-programmes/production-support/wcf-classic.html',
    ],
    classify({ hostname, pathname }) {
      if (hostname !== 'www.berlinale.de') return null;
      if (pathname === '/en/wcf/home/welcome.html' || pathname.endsWith('/production-support/all-programmes.html')) {
        return indexed();
      }
      const slug = /^\/en\/wcf\/funding-programmes\/(?:production-support\/)?([a-z0-9-]+)\.html$/.exec(pathname)?.[1];
      return slug && slug !== 'faq' ? program(slug) : null;
    },
    relatedDocument({ hostname, pathname }, programId) {
      return hostname === 'www.berlinale.de' && programId?.startsWith('wcf-') &&
        /^\/media\/download\/wcf\/[^/]+\.pdf$/i.test(pathname);
    },
  },
  {
    id: 'iffr',
    organization: 'International Film Festival Rotterdam · Hubert Bals Fund',
    entries: [iff],
    classify({ hostname, pathname }) {
      if (!['iffr.com', 'www.iffr.com'].includes(hostname)) return null;
      if (pathname.replace(/\/$/, '') === new URL(iff).pathname) return indexed();
      const slug = /^\/en\/hubert-bals-fund\/funding-schemes\/([a-z0-9-]+)\/?$/.exec(pathname)?.[1];
      return slug ? program(slug) : null;
    },
    relatedDocument({ hostname, pathname }, programId) {
      return ['iffr.com', 'www.iffr.com'].includes(hostname) && Boolean(programId) && /\.pdf$/i.test(pathname);
    },
  },
  {
    id: 'sundance',
    organization: 'Sundance Institute',
    entries: ['https://www.sundance.org/documentary-fund/'],
    classify({ hostname, pathname }) {
      return ['www.sundance.org', 'sundance.org'].includes(hostname) && /^\/documentary-fund\/?$/.test(pathname) ?
        program('documentary-fund') : null;
    },
  },
  {
    id: 'cnc',
    organization: 'Centre national du cinéma et de l’image animée',
    entries: ['https://www.cnc.fr' + cncPath],
    classify({ hostname, pathname }) {
      return hostname === 'www.cnc.fr' && pathname.replace(/\/$/, '') === cncPath ? program('cinemas-du-monde') : null;
    },
    relatedDocument({ hostname, pathname }, programId) {
      return hostname === 'www.cnc.fr' && programId === 'cinemas-du-monde' &&
        /^\/documents\/36995\/165400\/[^/]*Int%C3%A9gration\+ACM\.pdf\/[a-f0-9-]+$/i.test(pathname);
    },
  },
];
