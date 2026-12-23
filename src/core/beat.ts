// O relógio da música, para o palco e para o Concerto do Guardião. Segue o áudio quando há tema a tocar;
// quando não há (ainda a calcular, ficheiros da pessoa, som por acordar), continua sozinho no mesmo andamento.
import { compose } from '../audio/composer';
import { music } from '../audio/player';
import { Beat, Score, scoreOf } from '../audio/score';

export class BeatClock {
  readonly score: Score;
  /** segundos dentro da volta */
  at: number;
  /** true quando está mesmo colado ao que se ouve */
  synced = false;
  private fresh = true;

  constructor(private world: string, private level: number, title: string, from = 0) {
    this.score = scoreOf(compose(world, level, title));
    this.at = from;
  }

  /** Avança `dt` segundos; devolve o tempo (batida) por onde acabou de passar, se passou por algum. */
  tick(dt: number): Beat | undefined {
    const L = this.score.length, before = this.at;
    const heard = music.position(this.world, this.level);
    this.synced = !!heard;
    this.at = heard ? heard.at % L : (this.at + Math.min(dt, 0.1)) % L;
    const first = this.fresh; this.fresh = false;
    // quanto se andou (uma volta ao princípio conta para a frente; um salto grande é um reacerto, não conta tempos)
    const moved = (this.at - before + L) % L;
    // o atraso do altifalante (Bluetooth) oscila e o relógio pode recuar uns milésimos: espera-se que volte a
    // andar para a frente, senão a mesma batida contava duas vezes e as muralhas trocavam cedo demais
    if (!first && L - moved < 0.5) { this.at = before; return undefined; }
    if (moved > 0.5 && !first) return undefined;
    let found: Beat | undefined;
    for (const b of this.score.beats) {
      const since = (this.at - b.t + L) % L;
      if (since < moved || (first && since < 0.02)) { found = b; break; }
    }
    return found;
  }

  /** Segundos até à batida mais próxima (negativo = já passou há pouco). */
  offBeat(): number {
    const L = this.score.length;
    let best = 9;
    for (const b of this.score.beats) {
      let d = b.t - this.at;
      if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
      if (Math.abs(d) < Math.abs(best)) best = d;
    }
    return best;
  }

  /** Há quantos segundos caiu o último golpe desta lista (Infinity se a lista não existe). */
  since(list: number[] | undefined): number {
    if (!list?.length) return Infinity;
    let lo = 0, hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] <= this.at) lo = mid + 1; else hi = mid; }
    return lo ? this.at - list[lo - 1] : this.at + this.score.length - list[list.length - 1];
  }

  /** A nota que está a soar agora numa pista. */
  sounding<T extends { t: number; len: number }>(list: T[]): T | undefined {
    let lo = 0, hi = list.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].t <= this.at) lo = mid + 1; else hi = mid; }
    const n = list[lo - 1];
    return n && this.at < n.t + n.len ? n : undefined;
  }
}
