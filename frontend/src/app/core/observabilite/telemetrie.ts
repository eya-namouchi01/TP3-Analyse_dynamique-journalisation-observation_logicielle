/**
 * Démarre OpenTelemetry dans le navigateur.
 *
 * <p>L'instrumentation du navigateur est expérimentale : ce fichier est le seul
 * à importer le SDK, l'exportateur et l'instrumentation de fetch.</p>
 *
 * <p>Les spans partent vers le Collector en OTLP/HTTP.</p>
 */
import { inject, Injectable } from '@angular/core';
import { FetchInstrumentation } from '@opentelemetry/browser-instrumentation/experimental/fetch';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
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
      spanProcessors: [
        new BatchSpanProcessor(new OTLPTraceExporter({ url: this.configuration.urlCollecteurOtlp })),
      ],
    });
    fournisseur.register();

    registerInstrumentations({
      tracerProvider: fournisseur,
      instrumentations: [
        new FetchInstrumentation({
          // L'exportateur utilise lui-même fetch : sans cela, chaque export créerait un span.
          ignoreUrls: [this.configuration.urlCollecteurOtlp],
          // traceparent n'est ajouté vers une autre origine que si elle est listée ici.
          // Une chaîne doit égaler l'URL entière : pour un préfixe, il faut une RegExp.
          propagateTraceHeaderCorsUrls: [new RegExp('^' + this.configuration.urlLocations)],
        }),
      ],
    });
  }
}
