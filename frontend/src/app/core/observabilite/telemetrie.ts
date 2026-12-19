/**
 * Starts OpenTelemetry in the browser.
 *
 * <p>Browser instrumentation is experimental, so this is the only file
 * that imports the OpenTelemetry SDK, the exporter and the fetch
 * instrumentation.</p>
 *
 * <p>Spans are sent to the Collector over OTLP/HTTP.</p>
 */
import { inject, Injectable } from '@angular/core';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {BatchSpanProcessor} from '@opentelemetry/sdk-trace-base';
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';

import { CONFIGURATION } from '../configuration';
import {OTLPTraceExporter} from "@opentelemetry/exporter-trace-otlp-http";
import {FetchInstrumentation} from "@opentelemetry/browser-instrumentation/experimental/fetch";
import {registerInstrumentations} from "@opentelemetry/instrumentation";

@Injectable({ providedIn: 'root' })
export class Telemetrie {
  private readonly configuration = inject(CONFIGURATION);

  demarrer(): void {
    const fournisseur = new WebTracerProvider({
      resource: resourceFromAttributes({
        [ATTR_SERVICE_NAME]: this.configuration.nomService,
        [ATTR_SERVICE_VERSION]: this.configuration.versionService,
      }),
      spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter({ url: this.configuration.urlCollecteurOtlp }))],
    });
    fournisseur.register();

    registerInstrumentations({
      tracerProvider: fournisseur,
      instrumentations: [
        new FetchInstrumentation({
          // The exporter itself uses fetch: without this, every export would create a span.
          ignoreUrls: [this.configuration.urlCollecteurOtlp],
          // traceparent is only added to another origin when it is listed here.
          // A string must match the whole URL, so a prefix needs a RegExp.
          propagateTraceHeaderCorsUrls: [new RegExp('^' + this.configuration.urlLocations)],}),
      ],
    });

  }
}
