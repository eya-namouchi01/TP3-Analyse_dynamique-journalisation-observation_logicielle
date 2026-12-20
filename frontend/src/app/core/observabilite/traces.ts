/**
 * One span per user gesture.
 *
 * <p>Only the stable API (@opentelemetry/api) is used here.
 * Without a started SDK, these calls do nothing.</p>
 */
import { Injectable } from '@angular/core';
import { SpanStatusCode, trace } from '@opentelemetry/api';

@Injectable({ providedIn: 'root' })
export class Traces {
  private readonly tracer = trace.getTracer('velos-frontend');

  /**
   * Runs the work inside a span; a thrown error puts the span in ERROR.
   * The work receives the trace id, read while the span is still current:
   * after an await, the browser has already lost it.
   */
  avecSpan<T>(nom: string, travail: (traceId: string) => Promise<T>): Promise<T> {
    return this.tracer.startActiveSpan(nom, async (span) => {
      try {
        return await travail(span.spanContext().traceId);
      } catch (cause) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw cause;
      } finally {
        span.end();
      }
    });
  }
}
