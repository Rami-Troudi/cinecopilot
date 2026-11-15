import {
  BadRequestException, Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Headers,
  HttpCode, Injectable, Param, ParseUUIDPipe, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { FundingStore } from './funding-store';
import { fundingRunBody } from './funding-project';

const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost']);
const publicHost = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?$/i;
const projectKey = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;
const resourceKey = /^[a-zA-Z0-9_-]{1,128}$/;

@Injectable()
export class LocalFundingGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    const host = request.headers.host ?? '';
    const origin = request.headers.origin;
    if (!loopback.has(process.env.HOST ?? '127.0.0.1') ||
        !loopback.has(request.socket.remoteAddress ?? '') || !publicHost.test(host) ||
        (origin !== undefined && origin !== 'http://' + host) ||
        Object.keys(request.headers).some((key) => key === 'forwarded' || key.startsWith('x-forwarded-'))) {
      throw new ForbiddenException('funding_api_local_only');
    }
    const expected = process.env.CINE_WRITE_TOKEN;
    if (expected) {
      const supplied = request.headers['x-cine-write-token'];
      if (typeof supplied !== 'string' || Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
          !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
        throw new ForbiddenException('invalid_write_token');
      }
    }
    return true;
  }
}

function validateProjectId(value: string) {
  if (!projectKey.test(value)) throw new BadRequestException('invalid_project_id');
  return value;
}

@ApiTags('Funding Intelligence')
@ApiHeader({ name: 'x-cine-write-token', required: false, description: 'Required when configured on the local API.' })
@Controller('projects/:projectId')
@UseGuards(LocalFundingGuard)
export class FundingController {
  constructor(private readonly store: FundingStore) {}

  @Post('funding-runs')
  @HttpCode(202)
  @ApiOperation({ summary: 'Queue a funding analysis and evaluation' })
  @ApiBody({ required: false, schema: { type: 'object', example: {
    reuseRunId: '69d5db85-f3ab-4cae-9534-3dbdf843aee5', eligibilityProfile: { primaryExploitation: 'TV' },
  } } })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  start(@Param('projectId') projectId: string, @Headers('idempotency-key') key?: string, @Body() body?: unknown) {
    const parsed = fundingRunBody.safeParse(body === undefined ? {} : body);
    if (!parsed.success) throw new BadRequestException('invalid_funding_eligibility_profile');
    if (key !== undefined && (typeof key !== 'string' || !resourceKey.test(key))) {
      throw new BadRequestException('invalid_idempotency_key');
    }
    return this.store.enqueue(validateProjectId(projectId), key, parsed.data.eligibilityProfile, parsed.data.reuseRunId);
  }

  @Get('funding-runs/:runId')
  run(@Param('projectId') projectId: string, @Param('runId', new ParseUUIDPipe({ version: '4' })) runId: string) {
    return this.store.job(validateProjectId(projectId), runId);
  }

  @Get('funding-opportunities')
  opportunities(@Param('projectId') projectId: string, @Query('history') history?: string, @Query('callId') callId?: string) {
    if ((history !== undefined || callId !== undefined) &&
        (history !== '1' || typeof callId !== 'string' || !resourceKey.test(callId))) {
      throw new BadRequestException('invalid_funding_history');
    }
    return this.store.list(validateProjectId(projectId), callId);
  }

  @Get('funding-opportunities/:id')
  opportunity(@Param('projectId') projectId: string, @Param('id') id: string) {
    if (!resourceKey.test(id)) throw new BadRequestException('invalid_funding_evaluation_id');
    return this.store.detail(validateProjectId(projectId), id);
  }
}
