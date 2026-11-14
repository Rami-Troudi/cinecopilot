import { Controller, Get, Query } from '@nestjs/common';
import { DomainService, DEFAULT_PROJECT_ID } from './domain.service';
import { OpportunityQueryDto } from './dto';

@Controller('opportunities')
export class OpportunitiesController {
  constructor(private readonly domain: DomainService) {}

  @Get()
  list(@Query() query: OpportunityQueryDto) {
    return this.domain.listMatches(query.projectId ?? DEFAULT_PROJECT_ID, query.type, query.limit);
  }
}
