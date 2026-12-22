/**
 * Le span d'un geste, vérifié avec un exportateur en mémoire.
 */
import { SpanStatusCode, trace } from '@opentelemetry/api';
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace-base';

import { Traces } from './traces';

describe('Traces', () => {
  const exportateur = new InMemorySpanExporter();

  beforeAll(() => {
    trace.setGlobalTracerProvider(
      new BasicTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exportateur)] }),
    );
  });

  afterEach(() => exportateur.reset());

  afterAll(() => trace.disable());

  it('passe au travail le TraceId du span et rend son résultat', async () => {
    let recu = '';

    const resultat = await new Traces().avecSpan('geste.essai', async (traceId) => {
      recu = traceId;
      return 42;
    });

    const [span] = exportateur.getFinishedSpans();
    expect(resultat).toBe(42);
    expect(span.name).toBe('geste.essai');
    expect(recu).toBe(span.spanContext().traceId);
    expect(span.status.code).toBe(SpanStatusCode.UNSET);
  });

  it('termine le span en erreur et relance l’erreur du travail', async () => {
    const panne = new Error('injoignable');

    await expect(
      new Traces().avecSpan('geste.essai', async () => {
        throw panne;
      }),
    ).rejects.toBe(panne);

    const [span] = exportateur.getFinishedSpans();
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
  });
});
