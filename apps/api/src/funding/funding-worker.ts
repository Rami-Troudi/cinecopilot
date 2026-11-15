import { HttpException, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { FundingRun } from '@prisma/client';
import { FundingEngineClient, FundingEngineError } from './funding-engine.client';
import type { FundingAnalysis } from './funding-contract';
import { evaluatePersistedFunding } from './funding-replay';
import { FundingStore, maxAttempts, type FundingJobInput } from './funding-store';

@Injectable()
export class FundingWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(FundingWorker.name);
  private readonly shutdown = new AbortController();
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;

  constructor(private readonly store: FundingStore, private readonly engine: FundingEngineClient) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => this.poll(), 750).unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    this.shutdown.abort();
    await this.active;
  }

  private poll() {
    if (this.active || this.shutdown.signal.aborted) return;
    this.active = this.processNext().catch(() => {
      if (!this.shutdown.signal.aborted) this.logger.warn('Funding queue operation failed.');
    }).finally(() => { this.active = undefined; });
  }

  private async processNext() {
    const run = await this.store.claim();
    if (!run) return;
    const leaseLost = new AbortController();
    const signal = AbortSignal.any([this.shutdown.signal, leaseLost.signal]);
    const heartbeat = setInterval(() => {
      void this.store.renew(run).then(({ count }) => {
        if (!count) leaseLost.abort();
      }, () => leaseLost.abort());
    }, 10_000).unref();
    try {
      await this.execute(run, signal);
    } finally {
      clearInterval(heartbeat);
    }
  }

  private async execute(run: FundingRun, signal: AbortSignal) {
    const input = run.input as unknown as FundingJobInput;
    let analysis: FundingAnalysis | undefined;
    try {
      signal.throwIfAborted();
      if (input.reuseRunId) {
        const saved = await this.store.reusableAnalysis(run.projectId, input.reuseRunId);
        const replay = await evaluatePersistedFunding(input.evaluation, saved);
        signal.throwIfAborted();
        await this.store.finish(run, replay.analysis, replay.evaluation, null);
        return;
      }
      analysis = await this.engine.analyze(input, signal);
      const codes = new Set([
        ...analysis.warnings.map(({ code }) => code),
        ...analysis.documents.flatMap((doc) => (doc.extractionErrors ?? []).map(({ code }) => code)),
      ]);
      if (!analysis.results.length) {
        if (codes.has('MODEL_UNAVAILABLE')) throw new FundingEngineError('MODEL_UNAVAILABLE');
        if (codes.has('ANALYSIS_TIMEOUT')) throw new FundingEngineError('ANALYSIS_TIMEOUT');
        if (codes.has('SEARCH_UNAVAILABLE')) throw new FundingEngineError('SEARCH_UNAVAILABLE');
        if (analysis.status === 'FAILED') throw new FundingEngineError('FUNDING_COLLECTION_FAILED');
      }
      const result = await this.engine.evaluate(analysis, input, signal);
      signal.throwIfAborted();
      await this.store.finish(run, analysis, result, null);
    } catch (error) {
      const failure = error instanceof FundingEngineError ? error : new FundingEngineError(
        input.reuseRunId && error instanceof HttpException ? error.message : 'FUNDING_JOB_FAILED',
      );
      if (this.shutdown.signal.aborted && run.attempts < maxAttempts) {
        await this.store.requeue(run, 'FUNDING_RUN_INTERRUPTED', 0);
      } else if (!signal.aborted && failure.retryable && run.attempts < maxAttempts) {
        await this.store.requeue(run, failure.code, failure.code === 'FUNDING_ENGINE_BUSY' ? 2_000 * run.attempts : 0);
      } else {
        await this.store.finish(run, analysis, undefined, signal.aborted ? 'FUNDING_RUN_INTERRUPTED' : failure.code);
      }
    }
  }
}
