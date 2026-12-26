/**
 * Journalisation structurée dans le navigateur.
 *
 * <p>Chaque ligne est écrite dans la console sous forme d'un objet JSON :
 * un nom d'événement stable dans « message », et des champs typés à côté.</p>
 */
import { Injectable } from '@angular/core';

export type Champs = Record<string, string | number | boolean | null | undefined>;

type Niveau = 'info' | 'warn' | 'error';

@Injectable({ providedIn: 'root' })
export class Journal {
  info(message: string, champs: Champs = {}): void {
    this.ecrire('info', message, champs);
  }

  warn(message: string, champs: Champs = {}): void {
    this.ecrire('warn', message, champs);
  }

  error(message: string, champs: Champs = {}): void {
    this.ecrire('error', message, champs);
  }

  private ecrire(niveau: Niveau, message: string, champs: Champs): void {
    console[niveau](JSON.stringify({ niveau: niveau.toUpperCase(), message, ...champs }));
  }
}
