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
import { FundingController, LocalFundingGuard } from './funding/funding.controller';
import { FundingEngineClient } from './funding/funding-engine.client';
import { FundingStore } from './funding/funding-store';
import { TeamController } from "./team/team.controller";
import { TeamService } from "./team/team.service";
import { FundingWorker } from './funding/funding-worker';

@Module({
  controllers: [
    HealthController,
    ProjectsController,
    OpportunitiesController,
    LocationsController,
    NetworkController,
    IntelligenceController,
    FundingController,
    TeamController,
  ],
  providers: [PrismaService, DomainService, IntelligenceService, FundingStore, FundingWorker, FundingEngineClient, LocalFundingGuard, TeamService],
})
export class AppModule {}
