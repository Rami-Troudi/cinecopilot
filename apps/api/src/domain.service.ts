import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { FilmProject as DbFilmProject, Prisma } from '@prisma/client';
import type { FilmProject, OpportunityMatch } from '@cine/contracts';
import { PrismaService } from './prisma.service';
import { UpdateProjectDto } from './dto';

export const DEFAULT_PROJECT_ID = 'les-voix-de-carthage';

function asStrings(value: Prisma.JsonValue | null | undefined): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

interface SeedOpportunity {
  id: string;
  type: string;
  name: string;
  organization: string;
  country: string;
  deadline: Date | null;
  summary: string;
  tags: string[];
  details: Prisma.InputJsonValue;
  score: number;
  reasons: string[];
  warnings: string[];
  sourceLabel: string;
  sourceUrl: string;
  confidence: number;
}

@Injectable()
export class DomainService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.seedIfEmpty();
  }

  private async seedIfEmpty() {
    if (await this.prisma.filmProject.count()) return;

    await this.prisma.filmProject.create({
      data: {
        id: DEFAULT_PROJECT_ID,
        title: 'Les Voix de Carthage',
        format: 'DOCUMENTARY',
        stage: 'DEVELOPMENT',
        country: 'Tunisie',
        languages: ['Arabe tunisien', 'Français'],
        runtimeMinutes: 72,
        budgetEur: 120000,
        financedEur: 32000,
        synopsis: 'Un documentaire sur la transmission de métiers et récits patrimoniaux entre générations.',
        themes: ['Patrimoine', 'Mémoire', 'Transmission'],
        premiereStatus: 'UNPREMIERED',
      },
    });

    const opportunities: SeedOpportunity[] = [
      {
        id: 'fund-1',
        type: 'FUNDING',
        name: 'Fonds cinéma — développement',
        organization: 'Programme régional',
        country: 'MENA',
        deadline: new Date('2026-11-28T23:59:59Z'),
        summary: 'Soutien au développement de projets audiovisuels à fort ancrage culturel.',
        tags: ['Développement', 'Documentaire'],
        details: { formats: ['DOCUMENTARY'], stages: ['DEVELOPMENT'], countries: ['Tunisie'], amountMaxEur: 25000 },
        score: 94,
        reasons: ['Tunisie éligible', 'Documentaire accepté', 'Stade développement compatible'],
        warnings: ['Budget détaillé à finaliser'],
        sourceLabel: 'Source exemple',
        sourceUrl: 'https://example.invalid/fund',
        confidence: .55,
      },
      {
        id: 'festival-1',
        type: 'FESTIVAL',
        name: 'Festival documentaire francophone',
        organization: 'Festival international',
        country: 'France',
        deadline: new Date('2026-12-10T23:59:59Z'),
        summary: 'Sélection documentaire francophone et internationale.',
        tags: ['Festival', 'Documentaire', 'Francophonie'],
        details: { formats: ['DOCUMENTARY'], subtitleLanguages: ['Français'], premiereRequirement: 'À vérifier' },
        score: 91,
        reasons: ['Documentaire long format accepté', 'Zone MENA compatible', 'Sous-titres français acceptés'],
        warnings: ['Vérifier la règle de première avant soumission'],
        sourceLabel: 'Règlement exemple',
        sourceUrl: 'https://example.invalid/festival',
        confidence: .55,
      },
      {
        id: 'contact-atlas',
        type: 'INDUSTRY_CONTACT',
        name: 'Atlas Films',
        organization: 'Société de production',
        country: 'Tunisie',
        deadline: null,
        summary: 'Production et coproduction de documentaires et œuvres culturelles.',
        tags: ['Producteur', 'Coproduction'],
        details: { city: 'Tunis', specialties: ['Documentaire', 'Coproduction'], markets: ['Maghreb', 'Europe'] },
        score: 88,
        reasons: ['Expérience documentaire', 'Coproduction Maghreb-Europe', 'Thématiques culturelles proches'],
        warnings: [],
        sourceLabel: 'Profil exemple',
        sourceUrl: 'https://example.invalid/atlas',
        confidence: .5,
      },
      {
        id: 'contact-nomad',
        type: 'INDUSTRY_CONTACT',
        name: 'Nomad Pictures',
        organization: 'Production exécutive',
        country: 'Tunisie',
        deadline: null,
        summary: 'Équipe de production exécutive pour tournages locaux et internationaux.',
        tags: ['Production', 'International'],
        details: { city: 'Tunis', specialties: ['Production exécutive'], markets: ['International'] },
        score: 84,
        reasons: ['Expérience de tournages internationaux', 'Implantation locale'],
        warnings: [],
        sourceLabel: 'Profil exemple',
        sourceUrl: 'https://example.invalid/nomad',
        confidence: .5,
      },
      {
        id: 'contact-medina',
        type: 'INDUSTRY_CONTACT',
        name: 'Medina Distribution',
        organization: 'Distribution',
        country: 'Tunisie / France',
        deadline: null,
        summary: 'Distribution de cinéma culturel entre la Tunisie et l’espace francophone.',
        tags: ['Distribution', 'Francophonie'],
        details: { cities: ['Tunis', 'Paris'], specialties: ['Distribution'], markets: ['Francophonie'] },
        score: 81,
        reasons: ['Positionnement cinéma culturel', 'Réseau francophone'],
        warnings: [],
        sourceLabel: 'Profil exemple',
        sourceUrl: 'https://example.invalid/medina',
        confidence: .5,
      },
    ];

    const locations = [
      ['loc-matmata', 'Matmata', 'Gabès', 9.967, 33.545, 94, ['Aride', 'Architecture vernaculaire', 'Village'], 'Paysage minéral et habitat troglodytique.'],
      ['loc-sidibou', 'Sidi Bou Saïd', 'Tunis', 10.348, 36.871, 91, ['Méditerranéen', 'Blanc et bleu', 'Village'], 'Village côtier à forte identité visuelle.'],
      ['loc-nefta', 'Nefta', 'Tozeur', 7.877, 33.873, 88, ['Oasis', 'Aride', 'Patrimoine'], 'Oasis et tissu ancien au bord du désert.'],
      ['loc-djerba', 'Djerba', 'Médenine', 10.855, 33.807, 86, ['Île', 'Architecture traditionnelle', 'Mer'], 'Paysages insulaires et menzels traditionnels.'],
      ['loc-zraoua', 'Zraoua', 'Gabès', 9.72, 33.63, 82, ['Village', 'Aride', 'Ruines'], 'Ancien village de montagne et textures minérales.'],
    ] as const;

    for (const [id, name, governorate, longitude, latitude, score, tags, summary] of locations) {
      opportunities.push({
        id,
        type: 'LOCATION',
        name,
        organization: 'Lieu de tournage',
        country: 'Tunisie',
        deadline: null,
        summary,
        tags: [...tags],
        details: { governorate, longitude, latitude },
        score,
        reasons: ['Environnement compatible avec la scène', 'Identité visuelle forte'],
        warnings: ['Accès logistique à confirmer'],
        sourceLabel: 'Donnée exemple',
        sourceUrl: `https://example.invalid/location/${id}`,
        confidence: .45,
      });
    }

    for (const item of opportunities) {
      await this.prisma.opportunity.create({
        data: {
          id: item.id,
          type: item.type,
          name: item.name,
          organization: item.organization,
          country: item.country,
          deadline: item.deadline,
          summary: item.summary,
          tags: item.tags,
          details: {
            ...(item.details as Record<string, unknown>),
            baseScore: item.score,
          },
          evidence: {
            create: [{
              sourceUrl: item.sourceUrl,
              sourceLabel: item.sourceLabel,
              confidence: item.confidence,
              inferred: true,
              demo: true,
            }],
          },
          matches: {
            create: [{
              projectId: DEFAULT_PROJECT_ID,
              eligible: true,
              score: item.score,
              reasons: item.reasons,
              warnings: item.warnings,
            }],
          },
        },
      });
    }
  }

  async listProjects(): Promise<FilmProject[]> {
    const rows = await this.prisma.filmProject.findMany({ orderBy: { updatedAt: 'desc' } });
    return rows.map((row) => this.mapProject(row));
  }

  async getProject(id: string): Promise<FilmProject> {
    const row = await this.prisma.filmProject.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('project_not_found');
    return this.mapProject(row);
  }

  async updateProject(id: string, dto: UpdateProjectDto): Promise<FilmProject> {
    const current = await this.getProject(id);
    const budget = dto.budgetEur ?? current.budgetEur;
    const financed = dto.financedEur ?? current.financedEur;
    if (budget !== undefined && financed !== undefined && financed > budget) {
      throw new BadRequestException('financedEur_cannot_exceed_budgetEur');
    }

    const row = await this.prisma.filmProject.update({
      where: { id },
      data: {
        title: dto.title,
        format: dto.format,
        stage: dto.stage,
        country: dto.country,
        languages: dto.languages,
        runtimeMinutes: dto.runtimeMinutes,
        budgetEur: dto.budgetEur,
        financedEur: dto.financedEur,
        synopsis: dto.synopsis,
        themes: dto.themes,
        premiereStatus: dto.premiereStatus,
      },
    });
    await this.recomputeProjectMatches(id);
    return this.mapProject(row);
  }

  async listMatches(projectId: string, type?: string, limit = 50): Promise<OpportunityMatch[]> {
    await this.getProject(projectId);
    const rows = await this.prisma.match.findMany({
      where: {
        projectId,
        opportunity: {
          status: 'ACTIVE',
          ...(type ? { type } : {}),
        },
      },
      include: { opportunity: { include: { evidence: true } } },
      orderBy: [{ eligible: 'desc' }, { score: 'desc' }],
      take: limit,
    });

    return rows.map((row) => this.mapMatch(row));
  }

  async dashboard(projectId: string) {
    const project = await this.getProject(projectId);
    const rows = await this.prisma.match.findMany({
      where: { projectId, opportunity: { status: 'ACTIVE' } },
      include: { opportunity: { include: { evidence: true } } },
      orderBy: [{ eligible: 'desc' }, { score: 'desc' }],
    });
    const matches = rows.map((row) => this.mapMatch(row));
    const count = (type: string) => matches.filter((match) => match.opportunity.type === type).length;
    return {
      project,
      priorityMatches: matches.slice(0, 3),
      stats: {
        total: matches.length,
        eligible: matches.filter((match) => match.eligible).length,
        funding: count('FUNDING'),
        festivals: count('FESTIVAL'),
        contacts: count('INDUSTRY_CONTACT'),
        locations: count('LOCATION'),
        bestScore: matches[0]?.score ?? 0,
      },
    };
  }

  async listLocations(projectId: string) {
    const matches = await this.listMatches(projectId, 'LOCATION', 100);
    return matches.map((match) => {
      const details = match.opportunity.details ?? {};
      return {
        id: match.opportunity.id,
        name: match.opportunity.name,
        governorate: String(details.governorate ?? ''),
        longitude: Number(details.longitude),
        latitude: Number(details.latitude),
        tags: match.opportunity.tags,
        description: match.opportunity.summary,
        matchScore: match.score,
        evidence: match.opportunity.evidence,
        reasons: match.reasons,
        warnings: match.warnings,
      };
    }).filter((location) => Number.isFinite(location.longitude) && Number.isFinite(location.latitude));
  }

  async listNetwork(projectId: string) {
    return this.listMatches(projectId, 'INDUSTRY_CONTACT', 100);
  }

  async getMatch(projectId: string, opportunityId: string): Promise<OpportunityMatch> {
    await this.getProject(projectId);
    const row = await this.prisma.match.findUnique({
      where: { projectId_opportunityId: { projectId, opportunityId } },
      include: { opportunity: { include: { evidence: true } } },
    });
    if (!row || row.opportunity.status !== 'ACTIVE') throw new NotFoundException('opportunity_match_not_found');
    return this.mapMatch(row);
  }

  private async recomputeProjectMatches(projectId: string) {
    const project = await this.getProject(projectId);
    const rows = await this.prisma.match.findMany({
      where: { projectId },
      include: { opportunity: true },
    });
    for (const row of rows) {
      const details = row.opportunity.details && typeof row.opportunity.details === 'object' && !Array.isArray(row.opportunity.details)
        ? row.opportunity.details as Record<string, unknown>
        : {};
      const formats = Array.isArray(details.formats) ? details.formats.filter((value): value is string => typeof value === 'string') : [];
      const stages = Array.isArray(details.stages) ? details.stages.filter((value): value is string => typeof value === 'string') : [];
      const countries = Array.isArray(details.countries) ? details.countries.filter((value): value is string => typeof value === 'string') : [];
      const baseScore = Number.isFinite(Number(details.baseScore)) ? Math.max(0, Math.min(100, Number(details.baseScore))) : 70;
      if (!formats.length && !stages.length && !countries.length) continue;

      const hardFailures: string[] = [];
      const reasons: string[] = [];
      if (formats.length) formats.includes(project.format) ? reasons.push('Format compatible') : hardFailures.push('Format non éligible');
      if (stages.length) stages.includes(project.stage) ? reasons.push('Stade compatible') : hardFailures.push('Stade non éligible');
      if (countries.length) countries.includes(project.country) ? reasons.push('Pays éligible') : hardFailures.push('Pays non éligible');

      await this.prisma.match.update({
        where: { id: row.id },
        data: {
          eligible: hardFailures.length === 0,
          score: hardFailures.length ? 0 : baseScore,
          reasons,
          warnings: hardFailures,
          rulesVersion: 'v2',
        },
      });
    }
  }

  private mapProject(row: DbFilmProject): FilmProject {
    return {
      id: row.id,
      title: row.title,
      format: row.format as FilmProject['format'],
      stage: row.stage as FilmProject['stage'],
      country: row.country,
      languages: asStrings(row.languages),
      runtimeMinutes: row.runtimeMinutes ?? undefined,
      budgetEur: row.budgetEur ?? undefined,
      financedEur: row.financedEur ?? undefined,
      synopsis: row.synopsis,
      themes: asStrings(row.themes),
      premiereStatus: row.premiereStatus as FilmProject['premiereStatus'],
    };
  }

  private mapMatch(
    row: Prisma.MatchGetPayload<{ include: { opportunity: { include: { evidence: true } } } }>,
  ): OpportunityMatch {
    return {
      projectId: row.projectId,
      eligible: row.eligible,
      score: row.score,
      reasons: asStrings(row.reasons),
      warnings: asStrings(row.warnings),
      opportunity: {
        id: row.opportunity.id,
        type: row.opportunity.type as OpportunityMatch['opportunity']['type'],
        name: row.opportunity.name,
        organization: row.opportunity.organization ?? undefined,
        country: row.opportunity.country ?? undefined,
        deadline: row.opportunity.deadline?.toISOString(),
        summary: row.opportunity.summary,
        tags: asStrings(row.opportunity.tags),
        details: row.opportunity.details && typeof row.opportunity.details === 'object' && !Array.isArray(row.opportunity.details)
          ? row.opportunity.details as Record<string, unknown>
          : undefined,
        evidence: row.opportunity.evidence.map((evidence) => ({
          sourceUrl: evidence.sourceUrl,
          sourceLabel: evidence.sourceLabel,
          retrievedAt: evidence.retrievedAt.toISOString(),
          confidence: evidence.confidence,
          excerpt: evidence.excerpt ?? undefined,
          inferred: evidence.inferred,
          demo: evidence.demo,
        })),
      },
    };
  }
}
