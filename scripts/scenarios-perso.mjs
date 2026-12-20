/**
 * Scenarios, played after the seven provided ones.
 *
 *     npm run scenarios:perso
 *
 * <p>Run them with both services started with the agent, to see the traces.
 * Every bike taken out is brought back to the same station,
 * so they can be played again without restarting the services.</p>
 *
 * <p>Each scenario has an observation goal: what it must show,
 * and in which signal.</p>
 */
import { ABONNE, SECRET, URL_LOCATIONS, appeler, exigerLesServices } from '../resources/lib.mjs';

await exigerLesServices();

const abonne = { courriel: ABONNE, motDePasse: SECRET };

function ouvrir(codeStation) {
  return appeler(`${URL_LOCATIONS}/locations`, {
    methode: 'POST',
    corps: { codeStation, ...abonne },
  });
}

function restituer(reference, codeStation) {
  return appeler(`${URL_LOCATIONS}/locations/${reference}/restitution`, {
    methode: 'POST',
    corps: { codeStation },
  });
}

const SCENARIOS = [
  {
    nom: 'P1. station inconnue',
    attendu: 404,
    but: 'refus venu du parc : WARN location.refusee (station_inconnue, parc), span location.ouverture en erreur',
    joue: () => ouvrir('ST-AILLEURS'),
  },
  {
    nom: 'P2. restitution en double',
    attendu: 409,
    but: 'refus décidé par locations seul : aucun appel au parc dans la trace, et aucune ligne de journal',
    joue: async () => {
      const ouverte = await ouvrir('ST-COMEDIE');
      const reference = ouverte.corps?.reference;
      await restituer(reference, 'ST-COMEDIE');
      // Only this second call is observed.
      return restituer(reference, 'ST-COMEDIE');
    },
  },
  {
    nom: 'P3. deux locations, un rapport',
    attendu: 200,
    but: 'deux location.ouverte et deux location.cloturee ; parc.consolidation_indice toujours vers 500 ms',
    joue: async () => {
      const a = await ouvrir('ST-COMEDIE');
      const b = await ouvrir('ST-COMEDIE');
      const rapport = await appeler(`${URL_LOCATIONS}/locations/${a.corps?.reference}/rapport`);
      await restituer(a.corps?.reference, 'ST-COMEDIE');
      await restituer(b.corps?.reference, 'ST-COMEDIE');
      return rapport;
    },
  },
];

console.log("scénario                          statut  attendu    durée  but d'observation");
console.log('-'.repeat(120));

let ecarts = 0;
for (const scenario of SCENARIOS) {
  const t0 = process.hrtime.bigint();
  let statut = 0;
  try {
    statut = (await scenario.joue()).statut;
  } catch (e) {
    console.error(`  ${scenario.nom} : ${e.message}`);
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  if (statut !== scenario.attendu) ecarts++;
  console.log(
    `${scenario.nom.padEnd(34)}${String(statut).padEnd(8)}${String(scenario.attendu).padEnd(8)}` +
      `${ms.toFixed(0).padStart(5)} ms  ${scenario.but}`,
  );
}

console.log('');
console.log(ecarts === 0 ? 'tous les statuts sont ceux attendus.' : `${ecarts} statut(s) différent(s) de l'attendu.`);
process.exitCode = ecarts === 0 ? 0 : 1;
