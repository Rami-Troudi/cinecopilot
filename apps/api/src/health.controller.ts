import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
      return { status: 'ok', service: 'cine-api', database: 'reachable' };
    } catch {
      throw new ServiceUnavailableException({
        status: 'degraded',
        service: 'cine-api',
        database: 'unreachable',
      });
    }
  }
}
