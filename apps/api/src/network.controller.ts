import { Controller, Get, Query } from '@nestjs/common';
import { DEFAULT_PROJECT_ID, DomainService } from './domain.service';

@Controller('network')
export class NetworkController {
  constructor(private readonly domain: DomainService) {}

  @Get()
  list(@Query('projectId') projectId?: string) {
    return this.domain.listNetwork(projectId ?? DEFAULT_PROJECT_ID);
  }
}
