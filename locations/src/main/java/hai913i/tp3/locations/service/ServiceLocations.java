package hai913i.tp3.locations.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

import io.opentelemetry.api.GlobalOpenTelemetry;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.StatusCode;
import io.opentelemetry.api.trace.Tracer;
import io.opentelemetry.context.Scope;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import hai913i.tp3.locations.depot.LocationDepot;
import hai913i.tp3.locations.domaine.Location;
import hai913i.tp3.locations.domaine.Tarif;
import hai913i.tp3.locations.parc.MouvementDistant;
import hai913i.tp3.locations.parc.MouvementRefuse;
import hai913i.tp3.locations.parc.ParcDistant;
import hai913i.tp3.locations.parc.ParcIndisponible;
import hai913i.tp3.locations.parc.StationDistante;
import hai913i.tp3.locations.parc.StationInconnue;

/**
 * Les règles de la location.
 *
 * <p>C'est la couche qui porte les décisions du métier :
 * qui a le droit de louer, quel vélo sort, combien coûte un trajet.
 * Elle s'appuie sur trois collaborateurs :
 * le registre des locations,
 * le parc (derrière un port, {@link ParcDistant})
 * et une horloge.</p>
 *
 * <p>Elle ignore qu'il existe un protocole HTTP.
 * Elle rend des objets du métier ou lève une faute du métier.</p>
 */
@Service
public class ServiceLocations {

    private static final Logger log = LoggerFactory.getLogger(ServiceLocations.class);
    private static final Tracer tracer = GlobalOpenTelemetry.getTracer("hai913i.tp3.locations");

    private final LocationDepot depot;
    private final ParcDistant parc;
    private final Abonnes abonnes;
    private final Clock horloge;

    ServiceLocations(LocationDepot depot, ParcDistant parc, Abonnes abonnes, Clock horloge) {
        this.depot = depot;
        this.parc = parc;
        this.abonnes = abonnes;
        this.horloge = horloge;
    }

    /** Les stations, telles que le parc les décrit. */
    public List<StationDistante> stations() {
        return parc.stations();
    }

    public List<Location> locations() {
        return depot.toutes();
    }

    public Location location(String reference) {
        return depot.parReference(reference)
                .orElseThrow(() -> new LocationIntrouvable(reference));
    }

    /**
     * Ouvre une location.
     * Vérifie l'abonné, fait retirer un vélo par le parc,
     * et enregistre le départ.
     *
     * <p>Le mot de passe sert à {@link Abonnes#verifier} et s'arrête là.
     * De l'adresse, seul le domaine est conservé.</p>
     *
     * @throws AbonneRefuse l'abonné n'a pas été reconnu
     */
    public Location ouvrir(String codeStation, String courriel, String motDePasse) {
        Span span = tracer.spanBuilder("location.ouverture").startSpan();
        try (Scope portee = span.makeCurrent()) {
            span.setAttribute("location.station_depart", codeStation);
            // Les catch restent dans la portée : le span est encore courant quand on le marque.
            try {
                String domaine = abonnes.verifier(courriel, motDePasse);
                MouvementDistant mouvement = parc.retirer(codeStation);
                span.addEvent("location.velo_retire");
                Location location = depot.ouvrir(mouvement.identifiantVelo(), codeStation,
                        horloge.instant(), domaine);
                span.setAttribute("location.reference", location.reference());
                log.atInfo()
                        .setMessage("location.ouverte")
                        .addKeyValue("location.reference", location.reference())
                        .addKeyValue("location.station_depart", codeStation)
                        .addKeyValue("location.velo", location.identifiantVelo())
                        .log();
                return location;
            }
            catch (AbonneRefuse e) {
                marquerEchec(span, "abonne_refuse", "locations", e);
                ouvertureRefusee(codeStation, "abonne_refuse", "locations");
                throw e;
            }
            catch (MouvementRefuse e) {
                marquerEchec(span, "aucun_velo_disponible", "parc", e);
                ouvertureRefusee(codeStation, "aucun_velo_disponible", "parc");
                throw e;
            }
            catch (StationInconnue e) {
                marquerEchec(span, "station_inconnue", "parc", e);
                ouvertureRefusee(codeStation, "station_inconnue", "parc");
                throw e;
            }
            catch (ParcIndisponible e) {
                marquerEchec(span, "parc_indisponible", "parc", e);
                // La demande ne peut pas être servie du tout : ERROR, avec l'exception.
                log.atError()
                        .setMessage("location.echec")
                        .addKeyValue("location.station_depart", codeStation)
                        .addKeyValue("location.motif", "parc_indisponible")
                        .addKeyValue("location.origine", "parc")
                        .setCause(e)
                        .log();
                throw e;
            }
        }
        finally {
            // Un span jamais terminé n'est jamais exporté.
            span.end();
        }
    }

    // Même motif et même origine que dans le journal : le span et le journal concordent.
    private static void marquerEchec(Span span, String motif, String origine, RuntimeException e) {
        span.setStatus(StatusCode.ERROR, motif);
        span.setAttribute("location.motif", motif);
        span.setAttribute("location.origine", origine);
        span.recordException(e);
    }

    private static void ouvertureRefusee(String codeStation, String motif, String origine) {
        log.atWarn()
                .setMessage("location.refusee")
                .addKeyValue("location.station_depart", codeStation)
                .addKeyValue("location.motif", motif)
                .addKeyValue("location.origine", origine)
                .log();
    }

    /**
     * Clôture une location.
     * Fait déposer le vélo par le parc,
     * puis calcule la durée et le montant.
     *
     * @throws LocationIntrouvable    la référence est inconnue
     * @throws LocationDejaCloturee   le vélo a déjà été rendu
     */
    public Location restituer(String reference, String codeStation) {
        Location location = location(reference);
        if (!location.enCours()) {
            throw new LocationDejaCloturee(reference);
        }
        parc.deposer(codeStation, location.identifiantVelo());
        Instant fin = horloge.instant();
        int duree = Tarif.dureeMinutes(location.debut(), fin);
        BigDecimal montant = Tarif.montant(duree);
        Location locationCloturee = depot.cloturer(reference, codeStation, fin, duree, montant);
        log.atInfo()
                .setMessage("location.cloturee")
                .addKeyValue("location.reference", reference)
                .addKeyValue("location.station_depart", location.codeDepart())
                .addKeyValue("location.station_arrivee", codeStation)
                .addKeyValue("location.duree_minutes", duree)
                .addKeyValue("location.montant_eur", montant)
                .log();
        return locationCloturee;
    }

    /**
     * Établit le rapport d'exploitation d'une location.
     *
     * <p>Pour cela, il faut une donnée que seul le parc sait calculer,
     * mais la calculer prend du temps.
     * C'est l'opération dont l'exploitation se plaint.</p>
     *
     * @throws LocationIntrouvable la référence est inconnue
     */
    public Rapport rapport(String reference) {
        Location location = location(reference);
        int indice = parc.indiceRotation(location.codeDepart());
        int locationsDepuis = depot.comptePourDepart(location.codeDepart());
        return new Rapport(reference, location.codeDepart(), indice, locationsDepuis);
    }
}