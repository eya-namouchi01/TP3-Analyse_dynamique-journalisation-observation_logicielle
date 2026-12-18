/**
 * Starts OpenTelemetry in the browser.
 *
 * <p>Browser instrumentation is experimental, so this is the only file
 * that imports the OpenTelemetry SDK.</p>
 *
 * <p>Spans are printed to the browser console.</p>
 */
import { inject, Injectable } from '@angular/core';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ConsoleSpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';

import { CONFIGURATION } from '../configuration';

@Injectable({ providedIn: 'root' })
export class Telemetrie {
  private readonly configuration = inject(CONFIGURATION);

  demarrer(): void {
    const fournisseur = new WebTracerProvider({
      resource: resourceFromAttributes({
        [ATTR_SERVICE_NAME]: this.configuration.nomService,
        [ATTR_SERVICE_VERSION]: this.configuration.versionService,
      }),
      spanProcessors: [new SimpleSpanProcessor(new ConsoleSpanExporter())],
    });
    fournisseur.register();
  }
}
