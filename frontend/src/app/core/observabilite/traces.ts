/**
 * Un span par geste de l'utilisateur.
 *
 * <p>Seule l'API stable (@opentelemetry/api) est utilisée ici.
 * Sans SDK démarré, ces appels ne font rien.</p>
 */
import { Injectable } from '@angular/core';
import { SpanStatusCode, trace } from '@opentelemetry/api';

@Injectable({ providedIn: 'root' })
export class Traces {
  private readonly tracer = trace.getTracer('velos-frontend');

  /**
   * Exécute le travail dans un span ; une erreur levée met le span en ERROR.
   * Le travail reçoit le TraceId, lu tant que le span est encore courant :
   * après un await, le navigateur l'a déjà perdu.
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
