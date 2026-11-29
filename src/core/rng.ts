/** Gerador pseudo-aleatório com semente (labirintos reproduzíveis e "labirinto do dia"). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ordena por uma chave calculada UMA vez para cada elemento (a menor primeiro).
 * Nunca sortear dentro do comparador de `sort`: o número de comparações muda de navegador para navegador
 * e o mesmo nível sairia diferente em cada telemóvel.
 */
export function sortByKey<T>(arr: T[], key: (x: T) => number): T[] {
  return arr.map((x) => ({ x, k: key(x) })).sort((a, b) => a.k - b.k).map((o) => o.x);
}

export function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
