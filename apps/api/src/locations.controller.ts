import { Controller, Get, Query } from '@nestjs/common';
import { DEFAULT_PROJECT_ID, DomainService } from './domain.service';

@Controller('locations')
export class LocationsController {
  constructor(private readonly domain: DomainService) {}

  @Get()
  list(@Query('projectId') projectId?: string) {
    return this.domain.listLocations(projectId ?? DEFAULT_PROJECT_ID);
  }
}
