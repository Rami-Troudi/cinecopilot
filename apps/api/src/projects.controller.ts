import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
} from '@nestjs/common';
import { DomainService } from './domain.service';
import { UpdateProjectDto } from './dto';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly domain: DomainService) {}

  @Get()
  list() {
    return this.domain.listProjects();
  }

  @Get(':id')
  one(@Param('id') id: string) {
    return this.domain.getProject(id);
  }

  @Get(':id/dashboard')
  dashboard(@Param('id') id: string) {
    return this.domain.dashboard(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
    @Headers('x-cine-write-token') token?: string,
  ) {
    const expected = process.env.CINE_WRITE_TOKEN;
    const host = process.env.HOST ?? '127.0.0.1';
    const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
    if (expected && token !== expected) throw new ForbiddenException('invalid_write_token');
    if (!expected && !loopback) throw new ForbiddenException('write_token_required_for_non_local_api');
    return this.domain.updateProject(id, dto);
  }
}
