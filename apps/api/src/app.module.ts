import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { ProjectsController } from './projects.controller';
import { OpportunitiesController } from './opportunities.controller';
import { LocationsController } from './locations.controller';
import { NetworkController } from './network.controller';
import { IntelligenceController } from './intelligence.controller';
import { PrismaService } from './prisma.service';
import { DomainService } from './domain.service';
import { IntelligenceService } from './intelligence.service';

@Module({
  controllers: [
    HealthController,
    ProjectsController,
    OpportunitiesController,
    LocationsController,
    NetworkController,
    IntelligenceController,
  ],
  providers: [PrismaService, DomainService, IntelligenceService],
})
export class AppModule {}
