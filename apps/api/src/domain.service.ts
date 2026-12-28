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
        country: 'Tunisia',
        languages: ['Tunisian Arabic', 'French'],
        runtimeMinutes: 72,
        budgetEur: 120000,
        financedEur: 32000,
        synopsis: 'A documentary about crafts and family stories handed down from one generation to the next.',
        themes: ['Heritage', 'Memory', 'Passing on'],
        premiereStatus: 'UNPREMIERED',
      },
    });

    const opportunities: SeedOpportunity[] = [
      {
        id: 'fund-1',
        type: 'FUNDING',
        name: 'Film fund: development',
        organization: 'Regional programme',
        country: 'MENA',
        deadline: new Date('2026-11-28T23:59:59Z'),
        summary: 'Development support for audiovisual projects with strong cultural roots.',
        tags: ['Development', 'Documentary'],
        details: { formats: ['DOCUMENTARY'], stages: ['DEVELOPMENT'], countries: ['Tunisia'], amountMaxEur: 25000 },
        score: 94,
        reasons: ['Tunisia is eligible', 'Documentary accepted', 'Compatible with the development stage'],
        warnings: ['Detailed budget to finish'],
        sourceLabel: 'Example source',
        sourceUrl: 'https://example.invalid/fund',
        confidence: .55,
      },
      {
        id: 'festival-1',
        type: 'FESTIVAL',
        name: 'French-language documentary festival',
        organization: 'International festival',
        country: 'France',
        deadline: new Date('2026-12-10T23:59:59Z'),
        summary: 'French-language and international documentary selection.',
        tags: ['Festival', 'Documentary', 'French-speaking countries'],
        details: { formats: ['DOCUMENTARY'], subtitleLanguages: ['French'], premiereRequirement: 'To check' },
        score: 91,
        reasons: ['Feature-length documentary accepted', 'MENA region compatible', 'French subtitles accepted'],
        warnings: ['Check the premiere rule before submitting'],
        sourceLabel: 'Example rules',
        sourceUrl: 'https://example.invalid/festival',
        confidence: .55,
      },
      {
        id: 'contact-atlas',
        type: 'INDUSTRY_CONTACT',
        name: 'Atlas Films',
        organization: 'Production company',
        country: 'Tunisia',
        deadline: null,
        summary: 'Production and co-production of documentaries and cultural works.',
        tags: ['Producer', 'Co-production'],
        details: { city: 'Tunis', specialties: ['Documentary', 'Co-production'], markets: ['Maghreb', 'Europe'] },
        score: 88,
        reasons: ['Documentary experience', 'Maghreb-Europe co-production', 'Similar cultural themes'],
        warnings: [],
        sourceLabel: 'Example profile',
        sourceUrl: 'https://example.invalid/atlas',
        confidence: .5,
      },
      {
        id: 'contact-nomad',
        type: 'INDUSTRY_CONTACT',
        name: 'Nomad Pictures',
        organization: 'Line production',
        country: 'Tunisia',
        deadline: null,
        summary: 'Line production team for local and international shoots.',
        tags: ['Production', 'International'],
        details: { city: 'Tunis', specialties: ['Line production'], markets: ['International'] },
        score: 84,
        reasons: ['Experience with international shoots', 'Local presence'],
        warnings: [],
        sourceLabel: 'Example profile',
        sourceUrl: 'https://example.invalid/nomad',
        confidence: .5,
      },
      {
        id: 'contact-medina',
        type: 'INDUSTRY_CONTACT',
        name: 'Medina Distribution',
        organization: 'Distribution',
        country: 'Tunisia / France',
        deadline: null,
        summary: 'Distribution of cultural cinema between Tunisia and French-speaking countries.',
        tags: ['Distribution', 'French-speaking countries'],
        details: { cities: ['Tunis', 'Paris'], specialties: ['Distribution'], markets: ['French-speaking countries'] },
        score: 81,
        reasons: ['Focus on cultural cinema', 'French-speaking network'],
        warnings: [],
        sourceLabel: 'Example profile',
        sourceUrl: 'https://example.invalid/medina',
        confidence: .5,
      },
    ];

    const locations = [
      ['loc-matmata', 'Matmata', 'Gabès', 9.967, 33.545, 94, ['Arid', 'Vernacular architecture', 'Village'], 'Mineral landscape and troglodyte homes.'],
      ['loc-sidibou', 'Sidi Bou Saïd', 'Tunis', 10.348, 36.871, 91, ['Mediterranean', 'White and blue', 'Village'], 'Coastal village with a strong visual identity.'],
      ['loc-nefta', 'Nefta', 'Tozeur', 7.877, 33.873, 88, ['Oasis', 'Arid', 'Heritage'], 'Oasis and old town at the edge of the desert.'],
      ['loc-djerba', 'Djerba', 'Médenine', 10.855, 33.807, 86, ['Island', 'Traditional architecture', 'Sea'], 'Island landscapes and traditional menzels.'],
      ['loc-zraoua', 'Zraoua', 'Gabès', 9.72, 33.63, 82, ['Village', 'Arid', 'Ruins'], 'Old mountain village with mineral textures.'],
    ] as const;

    for (const [id, name, governorate, longitude, latitude, score, tags, summary] of locations) {
      opportunities.push({
        id,
        type: 'LOCATION',
        name,
        organization: 'Filming location',
        country: 'Tunisia',
        deadline: null,
        summary,
        tags: [...tags],
        details: { governorate, longitude, latitude },
        score,
        reasons: ['Setting suits the scene', 'Strong visual identity'],
        warnings: ['Logistical access to confirm'],
        sourceLabel: 'Example data',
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
      if (formats.length) formats.includes(project.format) ? reasons.push('Format compatible') : hardFailures.push('Format not eligible');
      if (stages.length) stages.includes(project.stage) ? reasons.push('Stage compatible') : hardFailures.push('Stage not eligible');
      if (countries.length) countries.includes(project.country) ? reasons.push('Country eligible') : hardFailures.push('Country not eligible');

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
