import { Body, Controller, Get, Post } from '@nestjs/common';
import { DomainService } from './domain.service';
import { ChatDto, ExplainDto, ResearchDto } from './dto';
import { IntelligenceService } from './intelligence.service';

@Controller('intelligence')
export class IntelligenceController {
  constructor(
    private readonly domain: DomainService,
    private readonly intelligence: IntelligenceService,
  ) {}

  @Get('health')
  health() {
    return this.intelligence.health();
  }

  @Post('research')
  async research(@Body() dto: ResearchDto) {
    const project = await this.domain.getProject(dto.projectId);
    return this.intelligence.discover(project, dto.kind);
  }

  @Post('explain')
  async explain(@Body() dto: ExplainDto) {
    const match = await this.domain.getMatch(dto.projectId, dto.opportunityId);
    return this.intelligence.explain(match);
  }

  @Post('chat')
  async chat(@Body() dto: ChatDto) {
    const [project, matches] = await Promise.all([
      this.domain.getProject(dto.projectId),
      this.domain.listMatches(dto.projectId),
    ]);
    return this.intelligence.chat(project, matches, dto.question);
  }
}
