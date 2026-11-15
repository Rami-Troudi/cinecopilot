const oifRules = 'https://www.imagesfrancophones.org/soutiens/fonds-image-de-la-francophonie/';
const berlinale = 'https://www.berlinale.de/en/wcf/';
const iff = 'https://iffr.com/en/hubert-bals-fund/funding-schemes';
const ibf = 'https://professionals.idfa.nl/en/training-funding/funding/fonds-idfa-bertha-classic/';
const cncPath = '/professionnels/aides-et-financements/multi-sectoriel/production/aide-aux-cinemas-du-monde_190862';
const cncBilateral = '/professionnels/aides-et-financements/aide-a-la-coproduction-doeuvres-cinematographiques-francotunisiennes_190766';
const oifRegulation = 'https://www.francophonie.org/sites/default/files/2026-03/fif_reglement_0226.pdf';
const ibfEuropeCall = 'https://professionals.idfa.nl/stories/call-for-entries-ibf-europe-minority-co-production/';
const ibfEuropeCountries = 'https://cdn2.assets-servd.host/idfa-cms/production/uploads/Professionals-Training-and-Funding/IBF-Europe-Country-List-2027.pdf?dm=1791887236';
const ibfEuropeContext = 'The IDFA Bertha Fund is now accepting project entries to the IBF Europe – Minority Co-production funding scheme. The deadline is January 15, 2027.';
const ibfEuropeStage = 'For the upcoming selection round, projects must be in post-production, from the editing stage through to rough cut.';
const indexed = (id = null) => ({ programId: id, directory: true });
const program = (programId) => ({ programId, directory: false });
const creaCall = 'https://ec.europa.eu/info/funding-tenders/opportunities/docs/2021-2027/crea/wp-call/2027/call-fiche_crea-media-2027-tvonline_en.pdf';
const creaTopic = 'tv-online-documentary';

export const fundingSources = [
  {
    id: 'eacea',
    organization: 'European Education and Culture Executive Agency',
    entries: [creaCall],
    classify(url) {
      return url.href === creaCall ? program(creaTopic) : null;
    },
    documentEditions: [{
      url: creaCall,
      sha256: 'e4fb3d3b288efa49dae4f7c9d12c658c5cc3ce502f5036772cdf3c53c937ac04',
      program: creaTopic,
      programName: 'Creative Europe MEDIA · TV and online content · Documentary projects',
      documentRole: 'CALL_REGULATIONS',
      cycle: 'CREA-MEDIA-2027-TVONLINE-2',
      edition: '1.0',
      publishedOn: '2026-09-30',
      application: { opensOn: '2026-09-30', closesOn: '2027-09-15', timezone: 'Europe/Brussels' },
      evidence: [
        { page: 2, excerpt: 'V1.0 – 30.09.2026' },
        { page: 8, excerpt: 'Call opening: 30 September 202 6 Deadline for submission: 10 February 2027 – 17:00:00 CET (Brussels) 15 September 2027 – 17:00:00 CET (Brussels)' },
        { page: 12, excerpt: 'CREA - MEDIA - 202 7 - TVONLINE - 2: creative documentaries (one - off or series) of a total duration of minimum 50 minutes.' },
      ],
      // Restrict extraction to the documentary topic within this multi-topic regulation.
      extractionScope: {
        page: 12,
        context: 'Only the production activities for the following works intended primarily for the purposes of television or online exploitation are eligible:',
        rule: 'CREA - MEDIA - 202 7 - TVONLINE - 2: creative documentaries (one - off or series) of a total duration of minimum 50 minutes.',
        fields: { allowedFormats: ['DOCUMENTARY'], runtimeMin: 50 },
      },
    }],
  },
  {
    id: 'oif',
    organization: 'Organisation internationale de la Francophonie',
    entries: [
      'https://www.francophonie.org/industries-culturelles-les-appels-a-projets-2026-8384',
      oifRules + 'reglement',
      oifRegulation,
    ],
    documentEditions: [{
      url: oifRegulation, sha256: 'dab8677151d0cda7bb55bdc0f91a6e82b91053a6bb6111207ff5094e05099650',
      program: 'fonds-image', programName: 'Fonds Image de la Francophonie',
      documentRole: 'GENERAL_REGULATIONS', edition: '2026-03-02', effectiveOn: '2026-03-02',
      evidence: [{ page: 1, excerpt: 'Règlement en vigueur à compter du 2 mars 2026' }],
    }],
    classify({ hostname, pathname, href }) {
      if (href === oifRegulation) return { ...indexed('fonds-image'), reference: true };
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
    entries: [ibf, ibfEuropeCall, ibfEuropeCountries],
    documentEditions: [{
      url: ibfEuropeCall,
      contentReview: {
        sections: ['Call for entries: IBF Europe – Minority Co-Production', 'Regulations'],
        sha256: '263241037e53f7064ff191ff6f2bac9646086407a4bbfcb68c4c7f6bfcddaa91',
      },
      program: 'ibf-europe', programName: 'IBF Europe – Minority Co-production',
      documentRole: 'CALL_ANNOUNCEMENT', cycle: '2027-01', edition: 'January 2027 official call',
      // The linked regulations page identifies 15 November as the opening date.
      // The call uses the applicant's time zone, so a local date boundary remains uncertain.
      application: { opensOn: '2026-11-15', closesOn: '2027-01-15', timezone: 'APPLICANT_LOCAL' },
      evidence: [{ page: null, excerpt: ibfEuropeContext }, { page: null, excerpt: ibfEuropeStage }],
      extractionScope: {
        page: null, context: ibfEuropeContext, rule: ibfEuropeStage,
        fields: { allowedStages: ['POST_PRODUCTION'] },
        requiredExcerpt: { allowedStages: 'must be in post-production' },
        limitPrompt: true,
      },
    }, {
      url: ibfEuropeCountries, sha256: '95e90f4535cc578e954e29489fc20c932a4676c6be1089b022952f85d1c7390a',
      program: 'ibf-europe', programName: 'IBF Europe – Minority Co-production',
      documentRole: 'ELIGIBLE_COUNTRY_ANNEX', cycle: '2027-01', edition: '2027 country list',
      evidence: [{ page: 1, excerpt: 'IBF Europe : list of eligible countries' }],
    }, {
      url: 'https://cdn2.assets-servd.host/idfa-cms/production/uploads/Professionals-Training-and-Funding/IBF-Classic-Country-List-2026.pdf?dm=1767799815',
      sha256: '22816f8b7c759d7eb13f2fc6c7a58eef7294298c20f846aacb5276ee29e7453f',
      program: 'ibf-classic',
      programName: 'IBF Classic',
      documentRole: 'ELIGIBLE_COUNTRY_ANNEX',
      cycle: '2026',
      edition: 'Classic 2026',
      superseded: {
        cycle: '2027',
        officialUrl: 'https://professionals.idfa.nl/attending/practical-information/key-dates-for-professionals/',
        excerpt: 'IBF Classic entries: December – February 10, 2027',
        reviewedOn: '2026-11-15',
      },
      evidence: [{ page: 1, excerpt: 'IDFA Bertha Fund – Classic 2026' }],
    }],
    classify({ hostname, pathname, href }) {
      if (href === ibfEuropeCall) return program('ibf-europe');
      if (href === ibfEuropeCountries) return { ...indexed('ibf-europe'), reference: true };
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
    entries: ['https://www.cnc.fr' + cncPath, 'https://www.cnc.fr' + cncBilateral],
    classify({ hostname, pathname }) {
      if (hostname === 'www.cnc.fr' && pathname.replace(/\/$/, '') === cncBilateral) {
        return { ...indexed('franco-tunisian-coproduction'), archiveNotice: 'Le fonds est désormais clos.' };
      }
      return hostname === 'www.cnc.fr' && pathname.replace(/\/$/, '') === cncPath ? program('cinemas-du-monde') : null;
    },
    relatedDocument({ hostname, pathname }, programId) {
      return hostname === 'www.cnc.fr' && programId === 'cinemas-du-monde' &&
        /^\/documents\/36995\/165400\/[^/]*Int%C3%A9gration\+ACM\.pdf\/[a-f0-9-]+$/i.test(pathname);
    },
  },
];
