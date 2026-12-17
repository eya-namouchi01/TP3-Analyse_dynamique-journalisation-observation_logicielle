/**
 * Démarre un service AVEC l'agent Java OpenTelemetry.
 *
 *     node scripts/demarrer-avec-agent.mjs parc
 *     node scripts/demarrer-avec-agent.mjs locations
 *
 * <p>Le JAR est le même que sans agent. On ajoute seulement
 * -javaagent et la configuration de l'agent, en propriétés système, avant -jar.
 * Rien n'est configuré dans le code.</p>
 *
 * <p>Tout argument en plus est transmis à la JVM, par exemple :</p>
 *
 *     node scripts/demarrer-avec-agent.mjs parc -Dparc.consolidation-ms=1200
 *
 * <p>L'agent se télécharge une fois : node resources/telecharger-agent.mjs</p>
 */
import { spawn } from 'node:child_process';
import path from 'node:path';

import { RACINE, SERVICES, argumentsJvm, attendrePortLibre, existe } from './lib.mjs';

const [nom, ...jvmEnPlus] = process.argv.slice(2);

if (!nom || !SERVICES[nom]) {
  console.error('usage : node scripts/demarrer-avec-agent.mjs <parc|locations> [arguments JVM...]');
  process.exit(2);
}

const agent = path.join(RACINE, 'opentelemetry-javaagent.jar');
if (!(await existe(agent))) {
  console.error('agent absent, téléchargez-le :');
  console.error('    node resources/telecharger-agent.mjs');
  process.exit(1);
}

// La configuration de l'agent.
//  - un nom de service distinct pour chacun : velos-parc, velos-locations ;
//  - les traces partent vers le Collector (jamais directement vers Jaeger) ;
//  - pas de métriques ni de journaux OTLP : les journaux restent dans journaux/.
const optionsAgent = [
  `-javaagent:${agent}`,
  `-Dotel.service.name=velos-${nom}`,
  '-Dotel.traces.exporter=otlp',
  '-Dotel.exporter.otlp.endpoint=http://localhost:4317',
  '-Dotel.exporter.otlp.protocol=grpc',
  '-Dotel.metrics.exporter=none',
  '-Dotel.logs.exporter=none',
];

let argv;
try {
  argv = await argumentsJvm(nom, [...optionsAgent, ...jvmEnPlus]);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const { port } = SERVICES[nom];
if (!(await attendrePortLibre(port, 5))) {
  console.error(`le port ${port} est deja occupe : arretez le processus qui l'utilise`);
  process.exit(1);
}

console.log(`demarrage de « ${nom} » AVEC l'agent (service velos-${nom}) sur le port ${port}`);
console.log(`ligne de commande : java ${argv.join(' ')}`);

const p = spawn('java', argv, { stdio: 'inherit' });
p.on('error', (e) => {
  console.error(`java introuvable : ${e.message}`);
  process.exit(1);
});
p.on('exit', (code, signal) => process.exit(signal ? 0 : code ?? 0));
